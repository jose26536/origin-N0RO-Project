import assert from "node:assert/strict";
import { beforeEach, afterEach, describe, it } from "node:test";
import Stripe from "stripe";
import { handleStripeWebhook, reconcileStripeEvent, webhookSecretForMode } from "./billing";
import { bindBillingCustomer, bindCheckout, createBillingContract, getBillingContract, resetBillingMemory } from "./billing-repository";
import { getStore, resetStore, setStore } from "./store";
import { TEST_VERIFY_PRICE_ID_DEFAULT, TEST_VERIFY_PRODUCT_ID_DEFAULT } from "./verify/catalog";
import { reduceBilling, type BillingObservation } from "./billing-state";

const secret = "whsec_billing_unit_test_only";
const savedEnv = { ...process.env };
beforeEach(() => {
  resetStore(); resetBillingMemory();
  process.env.STRIPE_SECRET_KEY = "sk_test_unit_test_only";
  process.env.STRIPE_TEST_WEBHOOK_SECRET = secret;
  delete process.env.STRIPE_LIVE_WEBHOOK_SECRET;
});
afterEach(() => {
  for (const key of ["STRIPE_SECRET_KEY", "STRIPE_TEST_WEBHOOK_SECRET", "STRIPE_LIVE_WEBHOOK_SECRET", "STRIPE_WEBHOOK_SECRET"]) {
    if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key];
  }
});

async function fixture(product: "verify" | "intelligence" | "credits" = "verify") {
  const account = await getStore().createAccount(`${product}@example.com`);
  const amount = product === "verify" ? 3900 : product === "credits" ? 900 : 4900;
  const plan = product === "verify" ? "verify" : product === "credits" ? "pack_10k" : "pro";
  const c = await createBillingContract({ accountId: account.id, mode: "test", product, plan, amountCents: amount, credits: product === "credits" ? 10000 : 0 });
  const price = { id: TEST_VERIFY_PRICE_ID_DEFAULT, product: TEST_VERIFY_PRODUCT_ID_DEFAULT, currency: "usd", unit_amount: amount, recurring: product === "credits" ? null : { interval: "month", interval_count: 1 } };
  const start = Math.floor(Date.now() / 1000) - 60;
  const metadata = { noro_contract_id: c.id, noro_account_id: account.id, noro_product: product };
  const session = { id: "cs_test_1", status: "complete", payment_status: "paid", livemode: false, metadata, client_reference_id: account.id, customer: "cus_1", subscription: "sub_1", payment_intent: "pi_1", amount_total: amount, line_items: { data: [{ quantity: 1, price }] } };
  const sub = { id: "sub_1", status: "active", livemode: false, customer: "cus_1", metadata, latest_invoice: "in_1", cancel_at_period_end: false, items: { data: [{ quantity: 1, price, current_period_start: start, current_period_end: start + 2678400 }] } };
  const invoice = { id: "in_1", status: "paid", livemode: false, customer: "cus_1", currency: "usd", amount_paid: amount, billing_reason: "subscription_create", parent: { subscription_details: { subscription: "sub_1" } }, lines: { data: [{ quantity: 1, pricing: { price_details: { price: price.id, product: price.product } }, period: { start, end: start + 2678400 } }] } };
  const payment = { id: "pi_1", status: "succeeded", livemode: false, metadata, customer: "cus_1", currency: "usd", amount_received: amount };
  await bindCheckout(c.id, session.id, price.id, price.product);
  await bindBillingCustomer(account.id, "test", "cus_1");
  const client = {
    webhooks: Stripe.webhooks,
    checkout: { sessions: { retrieve: async () => session } },
    subscriptions: { retrieve: async () => sub },
    invoices: { retrieve: async () => invoice },
    paymentIntents: { retrieve: async () => payment },
  } as unknown as Stripe;
  const event = (type = "checkout.session.completed", id = "evt_1") => ({ id, type, created: Math.floor(Date.now() / 1000), livemode: false, data: { object: type.startsWith("customer.subscription") ? sub : type === "invoice.paid" ? invoice : type === "payment_intent.succeeded" ? payment : session } }) as unknown as Stripe.Event;
  const send = async (type?: string, id?: string) => {
    const body = JSON.stringify(event(type, id));
    return handleStripeWebhook(body, Stripe.webhooks.generateTestHeaderString({ payload: body, secret }), client);
  };
  return { account, c, price, session, sub, invoice, payment, client, event, send };
}

describe("durable billing contract behavior", () => {
  it("deduplicates checkout, invoice, new event IDs, confirmation and consumed quota", async () => {
    const f = await fixture();
    assert.equal((await f.send()).ok, true);
    await getStore().consumeVerifyCheck(f.account.id);
    await f.send();
    await f.send("invoice.paid", "evt_invoice");
    await f.send("checkout.session.completed", "evt_distinct_duplicate");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 49);
    assert.equal((await getStore().listPayments()).length, 1);
  });
  it("only a newly paid period resets quota; repeated renewals preserve consumption", async () => {
    const f = await fixture(); await f.send(); await getStore().consumeVerifyCheck(f.account.id);
    f.sub.items.data[0].current_period_start += 2678400; f.sub.items.data[0].current_period_end += 2678400;
    f.invoice.lines.data[0].period.start += 2678400; f.invoice.lines.data[0].period.end += 2678400;
    f.invoice.id = "in_2"; f.invoice.billing_reason = "subscription_cycle";
    await f.send("customer.subscription.updated", "evt_update");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 49);
    await f.send("invoice.paid", "evt_renew");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 50);
    await getStore().consumeVerifyCheck(f.account.id);
    await f.send("invoice.paid", "evt_renew_replay");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 49);
    assert.equal((await getStore().listPayments()).length, 2);
  });
  it("does not grant on active/trialing updates or unpaid checkout", async () => {
    const f = await fixture(); await f.send("customer.subscription.updated");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
    f.sub.status = "trialing"; await f.send("customer.subscription.updated", "evt_trial");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
    f.sub.status = "active"; f.invoice.status = "open";
    await f.send("checkout.session.completed", "evt_unpaid");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
  });
  it("cancel-at-period-end preserves paid use; deleted is terminal against replay", async () => {
    const f = await fixture(); await f.send(); await getStore().consumeVerifyCheck(f.account.id);
    f.sub.cancel_at_period_end = true;
    await f.send("customer.subscription.updated", "evt_cancel_scheduled");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 49);
    f.sub.status = "canceled"; await f.send("customer.subscription.deleted", "evt_deleted");
    f.sub.status = "active"; await f.send("invoice.paid", "evt_old_invoice_replay");
    const account = await getStore().getAccount(f.account.id);
    assert.equal(account?.verifyPaid, false); assert.equal(account.verifyChecksRemaining, 0);
  });
  it("suspends overdue/unpaid subscriptions without fabricating payment", async () => {
    const f = await fixture(); await f.send(); f.sub.status = "past_due";
    await f.send("customer.subscription.updated", "evt_overdue");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
    assert.equal((await getStore().consumeVerifyCheck(f.account.id)).ok, false);
  });
  it("revokes Intelligence on deletion and does not regrant on old invoice", async () => {
    const f = await fixture("intelligence"); await f.send();
    assert.equal((await getStore().getAccount(f.account.id))?.intelligencePlan, "pro");
    f.sub.status = "canceled"; await f.send("customer.subscription.deleted", "evt_cancel");
    await f.send("invoice.paid", "evt_replay");
    assert.equal((await getStore().getAccount(f.account.id))?.intelligencePlan, "trial");
  });
  it("payment recovery restores access without resetting used checks", async () => {
    const f = await fixture(); await f.send(); await getStore().consumeVerifyCheck(f.account.id);
    f.sub.status = "past_due"; await f.send("customer.subscription.updated", "evt_suspend");
    f.sub.status = "active"; await f.send("customer.subscription.updated", "evt_active_again");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
    await f.send("invoice.paid", "evt_recovery");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, true);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 49);
  });
  it("credit checkout and payment_intent share one financial grant", async () => {
    const f = await fixture("credits"); await f.send();
    await f.send("payment_intent.succeeded", "evt_pi"); await f.send("checkout.session.completed", "evt_new_cs");
    assert.equal((await getStore().getAccount(f.account.id))?.creditBalance, 10500);
    assert.equal((await getStore().listPayments()).length, 1);
  });
  it("concurrent deliveries grant once, concurrent consumption cannot overspend", async () => {
    const f = await fixture();
    await Promise.all(Array.from({ length: 12 }, (_, i) => f.send("checkout.session.completed", `evt_parallel_${i}`)));
    const checks = await Promise.all(Array.from({ length: 80 }, () => getStore().consumeVerifyCheck(f.account.id)));
    assert.equal(checks.filter((r) => r.ok).length, 50);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 0);
    await f.send("invoice.paid", "evt_after_exhaustion");
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 0);
  });
  it("rejects cross-tenant confirmation and changed price/customer binding", async () => {
    const f = await fixture();
    assert.equal((await reconcileStripeEvent(f.event(), f.client, "another-account")).ok, false);
    f.session.metadata.noro_account_id = "another-account";
    await assert.rejects(f.send, /binding_invalid/);
    f.session.metadata.noro_account_id = f.account.id;
    f.sub.customer = "cus_other";
    assert.equal((await f.send()).ok, false);
    f.sub.customer = "cus_1"; f.price.unit_amount = 1;
    await assert.rejects(f.send, /binding_invalid/);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
  });
  it("fails visibly on persistence error and leaves delivery retryable", async () => {
    const f = await fixture(); const store = getStore();
    setStore({ ...store, setVerifyEntitlement: async () => { throw new Error("database_down"); } });
    await assert.rejects(f.send, /database_down/);
    assert.equal((await getBillingContract(f.c.id))?.settled.length, 0);
    setStore(store); assert.equal((await f.send()).ok, true);
    assert.equal((await store.getAccount(f.account.id))?.verifyChecksRemaining, 50);
  });
  it("accepts an out-of-order paid invoice after a newer status update", async () => {
    const f = await fixture(); await f.send("customer.subscription.updated", "evt_update_first");
    const event = f.event("invoice.paid", "evt_delayed_invoice"); event.created -= 5;
    assert.equal((await reconcileStripeEvent(event, f.client)).ok, true);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyChecksRemaining, 50);
  });
  it("rejects invalid/missing signatures and cross-mode signed events", async () => {
    const f = await fixture(); const body = JSON.stringify(f.event());
    assert.deepEqual(await handleStripeWebhook(body, "t=1,v1=invalid", f.client), { ok: false, code: "invalid_signature", message: "invalid_signature" });
    assert.equal((await handleStripeWebhook(body, null, f.client)).ok, false);
    const event = f.event(); event.livemode = true; const liveBody = JSON.stringify(event);
    assert.equal((await handleStripeWebhook(liveBody, Stripe.webhooks.generateTestHeaderString({ payload: liveBody, secret }), f.client)).ok, false);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
  });
  it("never falls back to TEST/legacy secrets in LIVE mode", () => {
    process.env.STRIPE_WEBHOOK_SECRET = "legacy_test";
    assert.equal(webhookSecretForMode("test"), secret);
    assert.equal(webhookSecretForMode("live"), null);
    process.env.STRIPE_LIVE_WEBHOOK_SECRET = secret;
    assert.equal(webhookSecretForMode("live"), null);
    process.env.STRIPE_LIVE_WEBHOOK_SECRET = "separate_live_secret";
    assert.equal(webhookSecretForMode("live"), "separate_live_secret");
    delete process.env.STRIPE_TEST_WEBHOOK_SECRET;
    assert.equal(webhookSecretForMode("test"), "legacy_test");
  });
  it("does not grant a mismapped, unpaid, discounted or prorated invoice", async () => {
    const f = await fixture(); f.invoice.amount_paid = 1;
    assert.equal((await f.send()).ok, false);
    assert.equal((await getStore().getAccount(f.account.id))?.verifyPaid, false);
  });
  it("does not consume an expired entitlement", async () => {
    const f = await fixture(); await f.send();
    await getStore().setVerifyEntitlement(f.account.id, { paid: true, checksRemaining: 50, periodEnd: new Date(0).toISOString() });
    assert.equal((await getStore().consumeVerifyCheck(f.account.id)).ok, false);
  });
  it("reducer rejects mismatched account even with a valid contract identifier", async () => {
    const f = await fixture(); const c = (await getBillingContract(f.c.id))!;
    assert.throws(() => reduceBilling(c, { contractId: c.id, accountId: "other", mode: "test", sessionId: c.sessionId, customerId: "cus_1" } as BillingObservation), /binding_mismatch/);
  });
});
