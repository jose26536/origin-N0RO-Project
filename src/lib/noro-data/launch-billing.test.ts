import assert from "node:assert/strict";
import { test } from "node:test";
import { getStore, resetStore } from "./store";
import { applyBillingObservation, bindCheckout, createBillingContract, resetBillingMemory } from "./billing-repository";
import { launchUsage, consumeLaunchQuota } from "./launch-quota";
import { LAUNCH_OFFERS } from "./launch-offers";
import { LIVE_LAUNCH_CATALOG, type LaunchProduct } from "./launch-catalog";
import type { BillingObservation } from "./billing-state";

test("all four products isolate grants, preserve consumption on replay, renew and revoke", async () => {
  resetStore(); resetBillingMemory();
  const store = getStore();
  for (const product of Object.keys(LIVE_LAUNCH_CATALOG) as LaunchProduct[]) {
    const account = await store.createAccount(`${product}@example.com`);
    const contract = await createBillingContract({ accountId: account.id, mode: "test", product, plan: "launch", amountCents: LAUNCH_OFFERS[product].monthlyUsd * 100, credits: 0, ...LIVE_LAUNCH_CATALOG[product] });
    await bindCheckout(contract.id, `cs_${product}`, contract.priceId!, contract.productId!);
    const start = Math.floor(Date.now() / 1000) - 30;
    const event: BillingObservation = { eventId: `evt_${product}`, eventType: "invoice.paid", created: start, mode: "test", accountId: account.id, contractId: contract.id, sessionId: `cs_${product}`, customerId: `cus_${product}`, subscriptionId: `sub_${product}`, status: "active", paymentId: `in_${product}`, periodStart: start, periodEnd: start + 2592000, amountCents: contract.amountCents };
    await applyBillingObservation(event);
    for (const other of Object.keys(LAUNCH_OFFERS) as LaunchProduct[]) assert.equal((await launchUsage(store, account.id, other)).limit, other === product ? LAUNCH_OFFERS[other].limit : 0);
    assert.equal((await store.getAccount(account.id))?.verifyPaid, product === "verify");
    assert.equal((await store.getAccount(account.id))?.intelligencePlan, "trial");
    await consumeLaunchQuota(store, account.id, product);
    await applyBillingObservation({ ...event, eventId: `duplicate_${product}` });
    assert.equal((await launchUsage(store, account.id, product)).used, 1);
    await applyBillingObservation({ ...event, eventId: `past_due_${product}`, paymentId: undefined, status: "past_due" });
    assert.equal((await launchUsage(store, account.id, product)).limit, 0);
    await applyBillingObservation({ ...event, eventId: `recover_${product}` });
    assert.equal((await launchUsage(store, account.id, product)).used, 1);
    await applyBillingObservation({ ...event, eventId: `renew_${product}`, paymentId: `renew_invoice_${product}`, periodStart: start + 2592000, periodEnd: start + 5184000 });
    assert.equal((await launchUsage(store, account.id, product)).used, 0);
    await applyBillingObservation({ ...event, eventId: `cancel_${product}`, paymentId: undefined, status: "canceled" });
    assert.equal((await launchUsage(store, account.id, product)).limit, 0);
  }
});

test("LIVE catalog validation checks every product, amount, interval and mode", async () => {
  const { validateLiveLaunchCatalog } = await import("./billing");
  const catalog = Object.entries(LIVE_LAUNCH_CATALOG).map(([product, mapping]) => ({ id: mapping.priceId, product: mapping.productId, livemode: true, active: true, currency: "usd", unit_amount: LAUNCH_OFFERS[product as LaunchProduct].monthlyUsd * 100, type: "recurring", recurring: { interval: "month", interval_count: 1, usage_type: "licensed" } }));
  const seen = new Set<string>();
  const client = { prices: { retrieve: async (id: string) => { seen.add(id); return catalog.find(p => p.id === id)!; } } } as unknown as Parameters<typeof validateLiveLaunchCatalog>[0];
  assert.equal(await validateLiveLaunchCatalog(client), true); assert.equal(seen.size, 4);
  for (const price of catalog) {
    for (const patch of [{ unit_amount: 1 }, { livemode: false }, { product: "wrong" }, { active: false }, { recurring: { interval: "year", interval_count: 1, usage_type: "licensed" } }]) {
      const original = structuredClone(price); Object.assign(price, patch);
      assert.equal(await validateLiveLaunchCatalog(client), false);
      Object.assign(price, original);
    }
  }
});

test("paid API allowance serves request 5000 with zero shared credits and blocks 5001", async () => {
  resetStore(); resetBillingMemory();
  const store = getStore();
  const account = await store.createAccount("api-quota@example.com");
  const key = await store.issueKey(account.id, "test", ["companies.search"]);
  await store.grant(account.id, -account.creditBalance, "test_zero_balance");
  const contract = await createBillingContract({ accountId: account.id, mode: "test", product: "api", plan: "launch", amountCents: 4900, credits: 0, ...LIVE_LAUNCH_CATALOG.api });
  await bindCheckout(contract.id, "cs_api_limit", contract.priceId!, contract.productId!);
  const start = Math.floor(Date.now() / 1000) - 30;
  await applyBillingObservation({ eventId: "evt_api_limit", eventType: "invoice.paid", created: start, mode: "test", accountId: account.id, contractId: contract.id, sessionId: "cs_api_limit", customerId: "cus_api_limit", subscriptionId: "sub_api_limit", status: "active", paymentId: "in_api_limit", periodStart: start, periodEnd: start + 2592000, amountCents: 4900 });
  await consumeLaunchQuota(store, account.id, "api", 4999);
  const { createGateway } = await import("./gateway");
  const { ProviderRouter } = await import("./router");
  const router = new ProviderRouter([]);
  router.get = () => ({ fetch: async () => { throw new Error("UNEXPECTED_UPSTREAM"); } }) as unknown as ReturnType<typeof router.get>;
  const gateway = createGateway({ store, router });
  const input = { apiKey: key.plaintextOnce!, category: "companies", action: "search", input: { q: "missing-company-unit-test" }, idempotencyKey: "included-request" };
  const result = await gateway.handle(input);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.meta.creditsCharged, 0);
  assert.equal((await launchUsage(store, account.id, "api")).used, 5000);
  assert.equal((await gateway.handle(input)).ok, true);
  assert.equal((await launchUsage(store, account.id, "api")).used, 5000);
  const blocked = await gateway.handle({ ...input, idempotencyKey: "over-limit" });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.code, "insufficient_credits");
  assert.equal((await launchUsage(store, account.id, "leads")).limit, 0);
});
