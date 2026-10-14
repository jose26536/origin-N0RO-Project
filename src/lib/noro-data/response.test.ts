import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import { applyBillingObservation, bindCheckout, createBillingContract, resetBillingMemory } from "./billing-repository";
import { handleV1Post } from "./http";
import { getKnowledgeStore, intelligenceEnvelope, resetKnowledgeStore } from "./intelligence";
import { handleIntelligence } from "./intelligence-http";
import { LIVE_LAUNCH_CATALOG } from "./launch-catalog";
import { LAUNCH_OFFERS } from "./launch-offers";
import { createNoroCoreResponse, withNoroCoreResponse, type NoroCoreResponse } from "./response";
import { getRuntime, resetRuntime } from "./runtime";
import { getStore, resetStore } from "./store";
import type { GatewaySuccess } from "./types";
import { handleUnifiedV1 } from "./v1-route";

function legacy(body: Record<string, unknown>) {
  const { canonical: _canonical, ...rest } = body;
  return rest;
}
function gatewayFixture(capability: GatewaySuccess["capability"], data: Record<string, unknown>): GatewaySuccess {
  return {
    ok: true, requestId: "req_fixture", capability, data,
    fieldProvenance: { people: "raw", companies: "raw" },
    meta: {
      provider: "apollo", cached: false, creditsCharged: 2, creditBalance: 98,
      freshnessSlaSeconds: 86400, commerciallyRedistributable: false, origin: "REFRESH",
      freshness: "live", fetchedAt: "2026-10-01T00:00:00Z",
      quote: { credits: 2, providerCostUsd: 0.002, estimatedGrossMargin: null, providerUnits: 1 },
    },
  };
}

describe("additive NORO canonical response", () => {
  const fixtures = [
    ["companies", { companies: [{ name: "Example", confidence: 0.7, evidence: [{ sourceId: "sec-edgar" }] }] }],
    ["people", { people: [{ name: "Ada", email: null, phone: null, provenance: { sourceId: "apollo", externalId: "a1" } }], ids: ["cs-1"], availability: [] }],
    ["enrichment", { people: [{ name: "Ada", email: null }], confidence: 0.8, provenance: { source: "apollo" } }],
    ["leads", { companies: [], people: [], availability: [{ source: "apollo", status: "plan_blocked" }] }],
    ["social", { results: [], availability: [{ source: "x", status: "credential_blocked" }] }],
  ] as const;

  for (const [capability, data] of fixtures) {
    it(`preserves ${capability} data and every legacy field`, () => {
      const body = { ok: true, data, provider: "noro-store", legacyFlag: false, pagination: { nextPageToken: null } };
      const snapshot = structuredClone(body);
      const response = withNoroCoreResponse(body);
      assert.deepEqual(legacy(response), snapshot);
      assert.deepEqual(body, snapshot, "must not mutate original result");
      assert.equal(response.canonical.data, body.data);
      assert.equal(response.canonical.metadata.provider, "noro-store");
      assert.equal(response.canonical.schemaVersion, "noro.core.v1");
      assert.deepEqual(response.canonical.errors, []);
    });
  }

  it("preserves Intelligence evidence and zero confidence/usage", () => {
    const body = intelligenceEnvelope({ requestId: "req_intel", origin: "DERIVED", data: [{ confidence: 0.4 }], confidence: 0, observedAt: "2026-09-30T00:00:00Z", creditsUsed: 0, creditsRemaining: 0, provenance: { observationIds: ["obs1"] }, evidence: { changes: 1 } });
    const canonical = createNoroCoreResponse(body, Date.parse("2026-10-01T00:00:00Z"));
    assert.deepEqual(legacy(withNoroCoreResponse(body)), body);
    assert.equal(canonical.metadata.confidence, 0);
    assert.equal(canonical.metadata.freshness.ageDays, 1);
    assert.deepEqual(canonical.metadata.provenance, body.provenance);
    assert.equal(canonical.quota.creditsUsed, 0);
    assert.equal(canonical.quota.creditsRemaining, 0);
  });

  it("does not invent provider, collection confidence, freshness or subscription quotas", () => {
    const canonical = createNoroCoreResponse({ ok: true, data: [{ confidence: 0.9 }] });
    assert.equal(canonical.metadata.provider, null);
    assert.equal(canonical.metadata.confidence, null);
    assert.equal(canonical.metadata.freshness.status, null);
    assert.equal(canonical.metadata.freshness.ageDays, null);
    assert.equal(canonical.metadata.availability, null);
    assert.deepEqual(canonical.quota, { creditsUsed: null, creditsRemaining: null, providerUnits: null });
    for (const confidence of [2, -1, NaN]) assert.equal(createNoroCoreResponse({ confidence }).metadata.confidence, null);
    for (const observedAt of ["bad-date", "2099-01-01T00:00:00Z"]) assert.equal(createNoroCoreResponse({ observedAt }, Date.parse("2026-10-01")).metadata.freshness.ageDays, null);
  });

  it("preserves unavailable provider errors and availability without claiming a provider exists", () => {
    const body = { ok: false, requestId: "req_failed", code: "provider_unconfigured", message: "Provider not configured", availability: { status: "BLOCKED", providerRequired: true }, errors: [{ field: "email", code: "missing" }] };
    const response = withNoroCoreResponse(body);
    assert.deepEqual(legacy(response), body);
    assert.equal(response.canonical.data, null);
    assert.equal(response.canonical.metadata.provider, null);
    assert.deepEqual(response.canonical.metadata.availability, body.availability);
    assert.deepEqual(response.canonical.errors, [...body.errors, { code: body.code, message: body.message }]);
  });

  it("maps gateway provenance, freshness and provider usage without changing quota units", () => {
    const body = gatewayFixture("people.search", { people: [], availability: [] });
    const canonical = createNoroCoreResponse(body, Date.parse("2026-10-02T00:00:00Z"));
    assert.deepEqual(canonical.metadata.provenance, body.fieldProvenance);
    assert.equal(canonical.metadata.freshness.status, "live");
    assert.equal(canonical.metadata.freshness.ageDays, 1);
    assert.equal(canonical.metadata.freshness.slaSeconds, 86400);
    assert.deepEqual(canonical.quota, { creditsUsed: 2, creditsRemaining: 98, providerUnits: 1 });
    assert.deepEqual(JSON.parse(JSON.stringify(withNoroCoreResponse(body))).data, body.data);
  });
});

describe("canonical HTTP adapter integration (no provider network)", () => {
  beforeEach(() => { resetStore(); resetRuntime(); resetBillingMemory(); resetKnowledgeStore(); });
  afterEach(() => mock.restoreAll());

  for (const [category, action, capability] of [
    ["companies", "search", "companies.search"],
    ["people", "search", "people.search"],
    ["people", "enrich", "people.enrich"],
    ["contacts", "enrich", "contacts.enrich"],
    ["leads", "search", "leads.search"],
    ["social", "search", "social.search"],
  ] as const) {
    it(`adds canonical to ${category}.${action} without altering the existing HTTP body`, async () => {
      const body = gatewayFixture(capability, { availability: [], confidence: 0.8 });
      mock.method(getRuntime().gateway, "handle", async () => body);
      const result = await handleV1Post({ category, action, rawBody: "{}" });
      assert.equal(result.status, 200);
      assert.deepEqual(legacy(result.body), {
        ...body, request_id: body.requestId, source: body.meta.provider,
        origin: body.meta.origin, freshness: body.meta.freshness, provenance: body.fieldProvenance,
        credits_used: 2, credits_remaining: 98, pagination: null,
      });
      const canonical = result.body.canonical as NoroCoreResponse;
      assert.deepEqual(canonical.data, body.data);
      assert.equal(canonical.metadata.confidence, 0.8);
      assert.equal(canonical.quota.providerUnits, 1);
    });
  }

  it("preserves actual authentication and validation error status codes", async () => {
    for (const [rawBody, status, code] of [["{}", 401, "unauthorized"], ["[", 400, "invalid_json"], ["x".repeat(40000), 413, "payload_too_large"]] as const) {
      const result = await handleV1Post({ category: "people", action: "search", rawBody });
      assert.equal(result.status, status);
      assert.equal(result.body.code, code);
      assert.equal((result.body.canonical as NoroCoreResponse).errors.length, 1);
      assert.equal(result.body.fabricated, false);
    }
    const intel = await handleIntelligence({ store: getStore(), resource: "signals", method: "GET", input: {} });
    assert.equal(intel.status, 401);
    assert.equal((intel.body.canonical as NoroCoreResponse).errors.length, 1);
  });

  it("preserves unavailable-provider HTTP body and status", async () => {
    const body = { ok: false as const, requestId: "req_unavailable", code: "provider_unconfigured", message: "Unavailable", fabricated: false as const };
    mock.method(getRuntime().gateway, "handle", async () => body);
    const result = await handleV1Post({ category: "contacts", action: "enrich", rawBody: "{}" });
    assert.equal(result.status, 400);
    assert.deepEqual(legacy(result.body), { ...body, request_id: body.requestId, payment_required: false, PAYMENT_REQUIRED: false });
    assert.equal((result.body.canonical as NoroCoreResponse).errors.length, 1);
  });

  it("covers the early route size rejection and preserves request-id headers", async () => {
    const request = new NextRequest("https://example.com/api/v1/noro-data/people/search", { method: "POST", headers: { "content-length": "40000" }, body: "{}" });
    const oversized = await handleUnifiedV1(request, "people", "search");
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).canonical.errors[0].code, "payload_too_large");
    const denied = await handleUnifiedV1(new NextRequest("https://example.com/api/v1/noro-data/people/search", { headers: { "x-request-id": "req_route" } }), "people", "search");
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get("x-request-id"), "req_route");
    assert.equal((await denied.json()).canonical.metadata.requestId, "req_route");
  });

  it("adds canonical to real stored Intelligence results without changing evidence or charging twice", async () => {
    const store = getStore();
    const account = await store.createAccount("p02-fixture@example.com");
    const key = await store.issueKey(account.id, "fixture", ["*"]);
    const contract = await createBillingContract({ accountId: account.id, mode: "test", product: "intelligence", plan: "launch", amountCents: LAUNCH_OFFERS.intelligence.monthlyUsd * 100, credits: 0, ...LIVE_LAUNCH_CATALOG.intelligence });
    await bindCheckout(contract.id, "cs_p02", contract.priceId!, contract.productId!);
    const start = Math.floor(Date.now() / 1000) - 30;
    await applyBillingObservation({ eventId: "evt_p02", eventType: "invoice.paid", created: start, mode: "test", accountId: account.id, contractId: contract.id, sessionId: "cs_p02", customerId: "cus_p02", subscriptionId: "sub_p02", status: "active", paymentId: "in_p02", periodStart: start, periodEnd: start + 2592000, amountCents: contract.amountCents });
    const entity = getKnowledgeStore().upsertEntity({ id: "company:fixture", type: "company", canonicalKey: "company:fixture", displayName: "Example", source: "sec-edgar", storagePolicy: "reusable_attributed", attributes: { domain: "example.com" } });
    const before = (await store.getAccount(account.id))!.creditBalance;
    const result = await handleIntelligence({ store, authorization: `Bearer ${key.plaintextOnce}`, resource: "entities", method: "GET", input: {}, clientRequestId: "req_p02" });
    assert.equal(result.status, 200);
    assert.deepEqual(legacy(result.body), intelligenceEnvelope({ requestId: "req_p02", origin: "STORE_HIT", data: [entity], creditsUsed: 1, creditsRemaining: before - 1 }));
    assert.deepEqual((result.body.canonical as NoroCoreResponse).data, [entity]);
    assert.equal((await store.getAccount(account.id))!.creditBalance, before - 1);
    assert.equal((await store.listUsage(account.id)).length, 1);
  });
});
