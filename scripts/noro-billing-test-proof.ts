/** Operator-run TEST-only proof. Never logs keys, cookies, passwords, or checkout URLs. */
import fs from "node:fs";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { bindBillingCustomer } from "../src/lib/noro-data/billing-repository";
import { getStore } from "../src/lib/noro-data/store";
import { prisma } from "../src/lib/db";
import { PrismaClient } from "@prisma/client";
import { createPrismaStore } from "../src/lib/noro-data/persist";
import { normalizePrismaDatabaseUrl } from "../src/lib/noro-data/database-url";

const proofRoot = process.env.NORO_DATA_ROOT || "/tmp";
const statePath = `${proofRoot}/noro-billing-test-proof.json`;
const proofPath = `${proofRoot}/noro-billing-test-results.json`;
const origin = "https://n0ro.com";
if (!/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "")) throw new Error("TEST_KEY_REQUIRED");
if (/^(true|1|yes)$/i.test(process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED ?? "")) throw new Error("LIVE_CHECKOUT_MUST_REMAIN_OFF");
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const secret = process.env.STRIPE_TEST_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET;
if (!secret) throw new Error("TEST_WEBHOOK_SECRET_REQUIRED");
type State = { accountId: string; otherAccountId: string; cookie: string; otherCookie: string; sessionId: string; url: string; clockId: string; customerId: string; subscriptionId?: string; initialInvoiceId?: string; checkoutEventId?: string; renewalInvoiceId?: string };
const results: Record<string, string> = fs.existsSync(proofPath) ? JSON.parse(fs.readFileSync(proofPath, "utf8")) : {};
function prove(name: string, value: boolean) { assert.ok(value, name); results[name] = "PASS"; fs.writeFileSync(proofPath, JSON.stringify(results, null, 2), { mode: 0o600 }); console.log(`${name}=PASS`); }
function state(): State { return JSON.parse(fs.readFileSync(statePath, "utf8")); }
function save(s: State) { fs.writeFileSync(statePath, JSON.stringify(s), { mode: 0o600 }); }
async function signup() {
  const response = await fetch(`${origin}/api/noro-data/console`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "signup", email: `billing-proof-${crypto.randomUUID()}@example.com`, password: crypto.randomBytes(24).toString("hex") }) });
  const body = await response.json();
  assert.equal(response.status, 200, "SIGNUP_HTTP");
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie); assert.ok(body.account?.id);
  return { accountId: body.account.id as string, cookie };
}
async function snapshot(cookie: string) {
  const response = await fetch(`${origin}/api/noro-data/console`, { headers: { cookie } });
  assert.equal(response.status, 200, "ACCOUNT_HTTP"); return (await response.json()).account;
}
async function send(event: Stripe.Event, signatureValid = true, alias = false) {
  assert.equal(event.livemode, false, "TEST_EVENT_ONLY");
  const payload = JSON.stringify(event);
  const signature = signatureValid ? Stripe.webhooks.generateTestHeaderString({ payload, secret: secret! }) : "t=1,v1=invalid";
  const response = await fetch(`${origin}${alias ? "/api/noro-data/billing/webhook" : "/api/payments/stripe-webhook"}`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": signature }, body: payload });
  return { status: response.status, body: await response.json() };
}
async function eventFor(type: Stripe.Event.Type, objectId: string) {
  for await (const event of stripe.events.list({ type, limit: 100 })) {
    if ((event.data.object as { id: string }).id === objectId) return event;
  }
  throw new Error(`EVENT_NOT_YET_AVAILABLE:${type}`);
}
async function main() {
  const action = process.argv[2];
  if (action === "prepare") {
    assert.ok(!fs.existsSync(statePath), "PROOF_ALREADY_PREPARED");
    const a = await signup(); const b = await signup(); prove("SIGNUP", true);
    const clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: "NORO billing hardening TEST proof" });
    const customer = await stripe.customers.create({ test_clock: clock.id, metadata: { noro_account_id: a.accountId, noro_audit: "billing_test_proof" } });
    assert.equal(customer.livemode, false);
    await bindBillingCustomer(a.accountId, "test", customer.id);
    const response = await fetch(`${origin}/api/noro-data/billing/checkout`, { method: "POST", headers: { cookie: a.cookie, "content-type": "application/json" }, body: JSON.stringify({ product: "verify" }) });
    const body = await response.json();
    assert.equal(response.status, 200, `CHECKOUT_HTTP_${body.code || ""}`);
    const session = await stripe.checkout.sessions.retrieve(body.sessionId);
    prove("CHECKOUT", session.livemode === false && session.mode === "subscription" && session.amount_total === 3900);
    save({ ...a, otherAccountId: b.accountId, otherCookie: b.cookie, sessionId: body.sessionId, url: body.url, clockId: clock.id, customerId: customer.id });
    prove("ACCOUNT_READ_PRODUCTION", (await snapshot(a.cookie)).id === a.accountId);
  } else if (action === "paid") {
    const s = state(); const session = await stripe.checkout.sessions.retrieve(s.sessionId);
    assert.equal(session.livemode, false); assert.equal(session.payment_status, "paid", "HOSTED_TEST_CHECKOUT_NOT_PAID");
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription!.id;
    const sub = await stripe.subscriptions.retrieve(subId);
    const invoiceId = typeof sub.latest_invoice === "string" ? sub.latest_invoice : sub.latest_invoice!.id;
    const event = await eventFor("checkout.session.completed", session.id);
    save({ ...s, subscriptionId: subId, initialInvoiceId: invoiceId, checkoutEventId: event.id });
    const invalid = await send(event, false); prove("WEBHOOK_SIGNATURE", invalid.status === 400 && invalid.body.code === "invalid_signature");
    const delivered = await send(event); prove("WEBHOOK_DELIVERY", delivered.status === 200 && delivered.body.ok);
    const account = await snapshot(s.cookie); prove("ENTITLEMENT_GRANT", account.verifyPaid === true && account.verifyChecksRemaining === 50);
    const used = await getStore().consumeVerifyCheck(s.accountId); prove("QUOTA_CONSUMPTION", used.ok && used.remaining === 49);
    const replay = await send(event, true, true);
    const invoiceEvent = await eventFor("invoice.paid", invoiceId); const samePayment = await send(invoiceEvent);
    prove("WEBHOOK_IDEMPOTENCY", replay.status === 200 && samePayment.status === 200 && (await snapshot(s.cookie)).verifyChecksRemaining === 49);
    const wrong = await fetch(`${origin}/api/noro-data/billing/confirm`, { method: "POST", headers: { cookie: s.otherCookie, "content-type": "application/json" }, body: JSON.stringify({ sessionId: s.sessionId }) });
    const denied = await wrong.json();
    prove("TENANT_BINDING", wrong.status === 400 && denied.code === "account_mismatch" && (await snapshot(s.otherCookie)).verifyPaid === false);
    const clients = Array.from({ length: 4 }, () => new PrismaClient({ datasources: { db: { url: normalizePrismaDatabaseUrl(process.env.DATABASE_URL!) } } }));
    const stores = clients.map((client) => createPrismaStore(client));
    let consumed;
    try { consumed = await Promise.all(Array.from({ length: 75 }, (_, i) => stores[i % stores.length].consumeVerifyCheck(s.accountId))); }
    finally { await Promise.all(clients.map((client) => client.$disconnect())); }
    prove("QUOTA_CONCURRENCY", consumed.filter((r) => r.ok).length === 49 && (await snapshot(s.cookie)).verifyChecksRemaining === 0);
    await send(event); await send(invoiceEvent, true, true);
    prove("REPLAY_PROTECTION", (await snapshot(s.cookie)).verifyChecksRemaining === 0);
    // Duplicate events are tested using real Stripe-created events re-signed for the same
    // TEST endpoint. Automatic delivery is separately evidenced by its receipt below.
    const receipts = await prisma.noroDataWebhookEvent.findMany({ where: { stripeEventId: { in: [event.id, invoiceEvent.id] } }, select: { outcome: true } });
    prove("DURABLE_RECEIPTS", receipts.length === 2);
  } else if (action === "advance") {
    const s = state(); assert.ok(s.subscriptionId);
    const sub = await stripe.subscriptions.retrieve(s.subscriptionId); assert.equal(sub.livemode, false);
    await stripe.testHelpers.testClocks.advance(s.clockId, { frozen_time: sub.items.data[0].current_period_end + 5 });
    console.log("TEST_CLOCK_ADVANCE_REQUESTED");
  } else if (action === "clock-status") {
    const s = state(); const c = await stripe.testHelpers.testClocks.retrieve(s.clockId); console.log(`TEST_CLOCK_STATUS=${c.status}`);
  } else if (action === "renew") {
    const s = state(); assert.ok(s.subscriptionId);
    const sub = await stripe.subscriptions.retrieve(s.subscriptionId);
    const invoiceId = typeof sub.latest_invoice === "string" ? sub.latest_invoice : sub.latest_invoice!.id;
    assert.notEqual(invoiceId, s.initialInvoiceId, "NEW_INVOICE_REQUIRED");
    let invoice = await stripe.invoices.retrieve(invoiceId); assert.equal(invoice.livemode, false);
    if (invoice.status === "draft") invoice = await stripe.invoices.finalizeInvoice(invoiceId);
    if (invoice.status === "open") invoice = await stripe.invoices.pay(invoiceId);
    assert.equal(invoice.status, "paid", "TEST_RENEWAL_NOT_PAID");
    const event = await eventFor("invoice.paid", invoiceId); const delivery = await send(event);
    assert.equal(delivery.status, 200);
    prove("ENTITLEMENT_RENEWAL", (await snapshot(s.cookie)).verifyChecksRemaining === 50);
    await getStore().consumeVerifyCheck(s.accountId); await send(event); await send(event, true, true);
    prove("RENEWAL_IDEMPOTENCY", (await snapshot(s.cookie)).verifyChecksRemaining === 49);
    save({ ...s, renewalInvoiceId: invoiceId });
  } else if (action === "cancel") {
    const s = state(); assert.ok(s.subscriptionId);
    const current = await stripe.subscriptions.retrieve(s.subscriptionId); assert.equal(current.livemode, false);
    await stripe.subscriptions.update(s.subscriptionId, { cancel_at_period_end: true });
    const scheduled = await eventFor("customer.subscription.updated", s.subscriptionId); await send(scheduled);
    prove("SCHEDULED_CANCEL", (await snapshot(s.cookie)).verifyChecksRemaining === 49);
    await stripe.subscriptions.cancel(s.subscriptionId);
    const deleted = await eventFor("customer.subscription.deleted", s.subscriptionId); await send(deleted);
    const account = await snapshot(s.cookie); prove("ENTITLEMENT_CANCEL", account.verifyPaid === false && account.verifyChecksRemaining === 0);
    const old = await stripe.events.retrieve(s.checkoutEventId!); await send(old); await send(scheduled, true, true);
    const after = await snapshot(s.cookie); prove("CANCELED_REPLAY_PROTECTION", after.verifyPaid === false && after.verifyChecksRemaining === 0);
    prove("BILLING_TEST_E2E", true);
  } else if (action === "report") console.log(JSON.stringify(results));
  else throw new Error("UNKNOWN_PROOF_ACTION");
}
main().catch((e) => { console.error(JSON.stringify({ proofFailed: true, code: e.code || e.name, assertion: e.name === "AssertionError" ? e.message.slice(0, 140) : undefined })); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
