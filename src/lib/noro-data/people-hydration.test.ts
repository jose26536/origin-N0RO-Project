import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { runB2b } from "./b2b";
import { CAPABILITIES } from "./catalog";
import { applyBillingObservation, bindCheckout, createBillingContract, resetBillingMemory } from "./billing-repository";
import { LIVE_LAUNCH_CATALOG } from "./launch-catalog";
import { LAUNCH_OFFERS } from "./launch-offers";
import { createMemoryDataLayer } from "./data-layer";
import { createGateway } from "./gateway";
import { getKnowledgeStore, resetKnowledgeStore } from "./intelligence";
import { listPeople, resetPeopleStore } from "./owned-network/people";
import { createApolloProvider, resetApolloPlanCache } from "./providers/apollo";
import { createCoresignalProvider } from "./providers/coresignal";
import { flattenNormalized, ProviderRouter } from "./router";
import { getStore, resetStore } from "./store";
import type { DataProvider } from "./types";

const spec = CAPABILITIES.find((c) => c.id === "people.search")!;
const fixture = { id: "apollo-1", name: "Ada Example", title: "CTO", email: "ada@example.com", phone_number: "+15555550100", linkedin_url: "https://www.linkedin.com/in/ada-example" };
function apollo(rows: unknown[], calls: { n: number }, status = 200) {
  return createApolloProvider({ apiKey: "fixture-apollo-key", fetchImpl: async () => {
    calls.n += 1;
    return Response.json(status === 200 ? { people: rows } : { error: "API_INACCESSIBLE" }, { status });
  } });
}
async function search(providers: DataProvider[], input: Record<string, unknown> = {}) {
  const result = await runB2b({ spec, input: { q: "Ada", ...input }, router: new ProviderRouter(providers), data: createMemoryDataLayer() });
  assert.equal(result.result.ok, true);
  return { result, data: flattenNormalized(result.result).data };
}

describe("P0.1 Apollo people hydration (fixtures only)", () => {
  beforeEach(() => { resetKnowledgeStore(); resetPeopleStore(); resetApolloPlanCache(); });

  it("returns Apollo people with contacts, provenance, provider cost and quota without persisting contacts", async () => {
    const calls = { n: 0 };
    const { result, data } = await search([apollo([fixture], calls)], { confirmPaid: true });
    const people = data.people as Array<Record<string, unknown>>;
    assert.equal(calls.n, 1);
    assert.equal(people[0].name, fixture.name);
    assert.equal(people[0].email, fixture.email);
    assert.equal(people[0].phone, fixture.phone_number);
    assert.equal(people[0].linkedinUrl, fixture.linkedin_url);
    assert.equal(people[0].guessed, false);
    const provenance = people[0].provenance as Record<string, unknown>;
    assert.equal(provenance.sourceId, "apollo");
    assert.equal(provenance.externalId, fixture.id);
    assert.equal(provenance.storagePolicy, "ttl_cache_noro_owned");
    assert.ok(Number.isFinite(Date.parse(String(provenance.observedAt))));
    assert.deepEqual(data.ids, []);
    assert.deepEqual(data.availability, []);
    assert.equal(result.providerId, "apollo");
    assert.equal(result.origin, "REFRESH");
    assert.equal(result.cached, false);
    assert.ok(result.result.ok);
    assert.equal(result.result.costUsd, 0.002);
    assert.equal(result.result.quotaUnits, 1);
    assert.equal(result.result.quotaBucket, "apollo.people.search");
    assert.equal(listPeople().length, 0);
    assert.equal(getKnowledgeStore().search("Ada", 20).length, 0);
  });

  it("keeps missing email and phone null", async () => {
    const { data } = await search([apollo([{ id: "a2", name: "Ada Missing" }], { n: 0 })], { confirmPaid: true });
    const person = (data.people as Array<Record<string, unknown>>)[0];
    assert.equal(person.email, null);
    assert.equal(person.phone, null);
  });

  it("returns stored people without provider calls even with paid confirmation", async () => {
    getKnowledgeStore().upsertEntity({ id: "person:stored", type: "person", canonicalKey: "person:stored", displayName: "Ada Stored", source: "noro-store", storagePolicy: "reusable_attributed", attributes: { email: null } });
    const calls = { n: 0 };
    const { result, data } = await search([apollo([fixture], calls)], { confirmPaid: true });
    assert.equal(calls.n, 0);
    assert.equal(result.providerId, "noro-store");
    assert.equal(result.origin, "STORE_HIT");
    assert.equal((data.people as Array<{ id: string }>)[0].id, "person:stored");
    assert.deepEqual(data.ids, []);
    assert.deepEqual(data.availability, []);
  });

  it("does not call Apollo without confirmation or with storeOnly", async () => {
    const calls = { n: 0 };
    const provider = apollo([fixture], calls);
    for (const input of [{}, { confirmPaid: true, storeOnly: true }, { confirmPaid: true, storeOnly: "true" }]) {
      const { data } = await search([provider], input);
      assert.deepEqual(data.people, []);
    }
    assert.equal(calls.n, 0);
  });

  it("preserves Coresignal IDs alongside hydrated Apollo people", async () => {
    const cs = createCoresignalProvider({ apiKey: "fixture-coresignal-key", fetchImpl: async () => Response.json([101, 102]) });
    const { result, data } = await search([cs, apollo([fixture], { n: 0 })], { confirmPaid: true });
    assert.deepEqual(data.ids, ["101", "102"]);
    assert.equal((data.people as unknown[]).length, 1);
    assert.equal(result.providerId, "apollo");
    assert.equal(result.quotaUnits, 1);
  });

  it("exposes plan-blocked responses without fabricating people or repeatedly calling Apollo", async () => {
    const calls = { n: 0 };
    const provider = apollo([], calls, 403);
    for (let i = 0; i < 2; i++) {
      const { result, data } = await search([provider], { confirmPaid: true });
      assert.deepEqual(data.people, []);
      assert.equal((data.availability as Array<{ status: string }>)[0].status, "plan_blocked");
      assert.ok(result.result.ok);
      assert.equal(result.result.costUsd, 0);
      assert.equal(result.quotaUnits, 0);
    }
    assert.equal(calls.n, 1);
  });

  it("records Apollo identity, cost and quota through the unchanged gateway", async () => {
    resetStore(); resetBillingMemory();
    const store = getStore();
    const account = await store.createAccount("p01-fixture@example.com");
    const contract = await createBillingContract({ accountId: account.id, mode: "test", product: "api", plan: "launch", amountCents: LAUNCH_OFFERS.api.monthlyUsd * 100, credits: 0, ...LIVE_LAUNCH_CATALOG.api });
    await bindCheckout(contract.id, "cs_p01_fixture", contract.priceId!, contract.productId!);
    const start = Math.floor(Date.now() / 1000) - 30;
    await applyBillingObservation({ eventId: "evt_p01_fixture", eventType: "invoice.paid", created: start, mode: "test", accountId: account.id, contractId: contract.id, sessionId: "cs_p01_fixture", customerId: "cus_p01_fixture", subscriptionId: "sub_p01_fixture", status: "active", paymentId: "in_p01_fixture", periodStart: start, periodEnd: start + 2592000, amountCents: contract.amountCents });
    await store.grant(account.id, 100, "fixture");
    const key = await store.issueKey(account.id, "fixture", ["*"]);
    const calls = { n: 0 };
    const gateway = createGateway({ store, router: new ProviderRouter([apollo([fixture], calls)]) });
    const response = await gateway.handle({ apiKey: key.plaintextOnce!, category: "people", action: "search", input: { q: "Ada", confirmPaid: true } });
    assert.equal(response.ok, true, JSON.stringify(response));
    assert.equal(calls.n, 1);
    if (!response.ok) return;
    assert.equal((response.data.people as unknown[]).length, 1);
    const usage = (await store.listUsage(account.id))[0];
    assert.equal(usage.provider, "apollo");
    assert.equal(usage.cogsUsd, 0.002);
    assert.equal(usage.providerUnits, 1);
    assert.ok(usage.credits > 0);
    const unauthorized = await gateway.handle({ category: "people", action: "search", input: { q: "Ada", confirmPaid: true } });
    assert.equal(unauthorized.ok, false);
    assert.equal(unauthorized.code, "unauthorized");
    const balance = (await store.getAccount(account.id))!.creditBalance;
    await store.grant(account.id, -balance, "fixture_zero_balance");
    const unfunded = await gateway.handle({ apiKey: key.plaintextOnce!, category: "people", action: "search", input: { q: "Another", confirmPaid: true } });
    assert.equal(unfunded.ok, false);
    assert.equal(unfunded.code, "insufficient_credits");
    assert.equal(calls.n, 1, "unauthorized/unfunded requests must not call Apollo");
  });
});
