import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertCustomerCanFund,
  buildMarginRecord,
  decideProviderRoute,
  quoteForRoute,
} from "./cost-engine";
import { createGateway } from "./gateway";
import { PRICING_POLICY } from "./pricing";
import { createPaidSimProvider } from "./providers/paid-sim";
import { ProviderRouter } from "./router";
import { createMemoryStore } from "./store";
import type { DataProvider, ProviderFetchResult } from "./types";

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

function coresignalCollect(counter: { n: number }): DataProvider {
  return {
    id: "coresignal",
    capabilityId: "companies.profile",
    supports: (action) =>
      action === "collect" ||
      action === "profile" ||
      action === "companies.profile" ||
      action === "search" ||
      action === "jobs.search",
    estimateCost: () => ({
      amountUsd: 0.01,
      kind: "ASSUMPTION",
      note: "Collect. Customer-funded.",
    }),
    async fetch(input): Promise<ProviderFetchResult> {
      counter.n += 1;
      const action = String(input.action ?? "");
      if (action.includes("job") || action === "search") {
        return {
          ok: true,
          raw: { ids: [] },
          normalized: { fields: { ids: raw([]), count: raw(0) } },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: 0,
        };
      }
      return {
        ok: true,
        raw: { name: "Acme Robotics", domain: "acme.test" },
        normalized: {
          fields: {
            name: raw("Acme Robotics"),
            domain: raw("acme.test"),
            employeesCount: raw(120),
            industry: raw("robotics"),
            country: raw("US"),
            attribution: raw("Source: Coresignal."),
          },
        },
        costUsd: 0.01,
        costKind: "ASSUMPTION",
        quotaUnits: 10,
      };
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: counter.n, errors: 0 }),
  };
}

function apolloBlocked(counter: { n: number }): DataProvider {
  return {
    id: "apollo",
    capabilityId: "companies.search",
    supports: (action) => action.includes("search") || action === "profile",
    estimateCost: () => ({ amountUsd: 0.002, kind: "ASSUMPTION", note: "plan gated" }),
    async fetch(): Promise<ProviderFetchResult> {
      counter.n += 1;
      return {
        ok: false,
        code: "plan_blocked",
        message: "Apollo discovery is not included in this account's plan.",
        retryable: false,
        quotaUnits: 0,
      };
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: counter.n, errors: 0 }),
  };
}

describe("ProviderCostRouter", () => {
  it("classifies store reuse vs customer-funded paid upstream", () => {
    assert.equal(
      decideProviderRoute({ storeFresh: true, estimatedProviderCostUsd: 0.01, spendKind: "paid" }),
      "STORE_HIT",
    );
    assert.equal(
      decideProviderRoute({ storeFresh: false, derived: true, estimatedProviderCostUsd: 0 }),
      "DERIVED",
    );
    assert.equal(
      decideProviderRoute({ storeFresh: false, estimatedProviderCostUsd: 0, spendKind: "free" }),
      "FREE_SOURCE",
    );
    assert.equal(
      decideProviderRoute({ storeFresh: false, estimatedProviderCostUsd: 0.01, spendKind: "paid" }),
      "PAID_UPSTREAM_CUSTOMER_FUNDED",
    );
  });

  it("STORE_HIT zeros provider COGS while keeping the NORO selling price", () => {
    const paid = quoteForRoute({
      route: "PAID_UPSTREAM_CUSTOMER_FUNDED",
      catalogCredits: 28,
      estimatedProviderCostUsd: 0.01,
    });
    const hit = quoteForRoute({
      route: "STORE_HIT",
      catalogCredits: 28,
      estimatedProviderCostUsd: 0.01,
    });
    assert.equal(paid.providerCostUsd, 0.01);
    assert.equal(hit.providerCostUsd, 0);
    assert.equal(paid.credits, 28);
    assert.equal(hit.credits, 28);
    assert.equal(paid.negativeMargin, false);
    assert.ok((paid.estimatedGrossMargin ?? 0) + 1e-9 >= PRICING_POLICY.marginFloorPct / 100);
  });

  it("records first-customer vs store-hit margin from the business example", () => {
    const credits = Math.round(0.02 / PRICING_POLICY.creditValueUsd);
    const first = buildMarginRecord({
      customerId: "c1",
      noroApiKeyId: "k1",
      requestId: "req_1",
      endpoint: "companies.profile",
      provider: "coresignal",
      origin: "REFRESH",
      providerUnits: 10,
      providerCostUsd: 0.01,
      customerCreditsCharged: credits,
      storeHit: false,
    });
    const later = buildMarginRecord({
      customerId: "c2",
      noroApiKeyId: "k2",
      requestId: "req_2",
      endpoint: "companies.profile",
      provider: "coresignal",
      origin: "STORE_HIT",
      providerUnits: 0,
      providerCostUsd: 0,
      customerCreditsCharged: credits,
      storeHit: true,
    });
    assert.equal(first.customerRevenueUsd, credits * PRICING_POLICY.creditValueUsd);
    assert.equal(first.providerCostUsd, 0.01);
    assert.ok(Math.abs(first.grossMarginUsd - (first.customerRevenueUsd - 0.01)) < 1e-12);
    assert.equal(later.providerCostUsd, 0);
    assert.equal(later.grossMarginUsd, later.customerRevenueUsd);
    assert.ok(later.grossMarginUsd > first.grossMarginUsd);
    assert.equal(later.storeHit, true);
  });

  it("fails closed when prepaid balance cannot cover the charge", () => {
    const denied = assertCustomerCanFund(0, 28);
    assert.equal(denied.ok, false);
    if (!denied.ok) {
      assert.equal(denied.code, "insufficient_credits");
      assert.match(denied.message, /PAYMENT_REQUIRED/);
    }
    assert.equal(assertCustomerCanFund(28, 28).ok, true);
  });
});

describe("HARD SAFETY: insufficient NORO credits never call a paid provider", () => {
  it("returns PAYMENT_REQUIRED / INSUFFICIENT_CREDITS and fetchCount stays 0", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("broke@example.com");
    await entitleTestAccount(store, account.id, "api");
    await store.forceCreditBalance(account.id, 0);
    const key = await store.issueKey(account.id, "k", ["*"]);
    const counter = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([coresignalCollect(counter), createPaidSimProvider()]),
    });
    const profile = await gw.handle({
      apiKey: key.plaintextOnce!,
      category: "companies",
      action: "profile",
      input: { domain: "acme.test" },
    });
    assert.equal(profile.ok, false);
    if (!profile.ok) {
      assert.equal(profile.code, "insufficient_credits");
      assert.equal(profile.payment_required, true);
      assert.match(profile.message, /PAYMENT_REQUIRED/);
      assert.match(profile.message, /paid provider was not called/i);
    }
    assert.equal(counter.n, 0, "CUSTOMER_BALANCE < REQUIRED_CHARGE ⇒ provider call MUST NOT occur");
    assert.equal((await store.getAccount(account.id))?.creditBalance, 0);

    const simCounterProvider = createPaidSimProvider();
    const simGw = createGateway({
      store,
      router: new ProviderRouter([simCounterProvider]),
    });
    const sim = await simGw.handle({
      apiKey: key.plaintextOnce!,
      category: "sim",
      action: "paid",
      input: {},
    });
    assert.equal(sim.ok, false);
    if (!sim.ok) {
      assert.equal(sim.code, "insufficient_credits");
      assert.equal(sim.payment_required, true);
    }
    assert.equal(simCounterProvider.usage().requests, 0);
  });

  it("does not call the provider when balance is positive but below the required charge", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("short@example.com");
    await entitleTestAccount(store, account.id, "api");
    await store.forceCreditBalance(account.id, 5);
    const key = await store.issueKey(account.id, "k", ["*"]);
    const counter = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([coresignalCollect(counter)]),
    });
    const res = await gw.handle({
      apiKey: key.plaintextOnce!,
      category: "companies",
      action: "profile",
      input: { domain: "acme.test" },
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, "insufficient_credits");
    assert.equal(counter.n, 0);
    assert.equal((await store.getAccount(account.id))?.creditBalance, 5);
  });
});

describe("NORO Store is a reusable data asset, not a per-customer proxy", () => {
  it("100 customers requesting already-stored reusable data cause one upstream call", async () => {
    const store = createMemoryStore();
    const counter = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([coresignalCollect(counter)]),
    });
    const secrets: string[] = [];
    for (let i = 0; i < 100; i += 1) {
      const account = await store.createAccount(`reuse-${i}@example.com`);
      await entitleTestAccount(store, account.id, "api");
      const key = await store.issueKey(account.id, "k", ["*"]);
      secrets.push(key.plaintextOnce!);
    }
    const first = await gw.handle({
      apiKey: secrets[0]!,
      category: "companies",
      action: "profile",
      input: { domain: "acme.test" },
    });
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.meta.origin, "REFRESH");
      assert.equal(first.meta.quote?.route, "PAID_UPSTREAM_CUSTOMER_FUNDED");
      assert.equal(first.meta.quote?.providerCostUsd, 0.01);
      assert.equal(first.data.name, "Acme Robotics");
    }
    assert.equal(counter.n, 1);

    const rest = [];
    for (let i = 1; i < 100; i += 1) {
      rest.push(
        await gw.handle({
          apiKey: secrets[i]!,
          category: "companies",
          action: "profile",
          input: { domain: "acme.test" },
        }),
      );
    }
    assert.equal(rest.every((r) => r.ok), true);
    assert.equal(
      rest.every((r) => r.ok && r.meta.origin === "STORE_HIT"),
      true,
    );
    assert.equal(counter.n, 1, "stored reusable data must not cause 100 upstream provider calls");
    const stats = await store.data.providerStats();
    assert.equal(stats.fetches, 1);
    assert.ok(stats.storeHits >= 99);
    const ledger = await store.listMarginLedger(100);
    const hits = ledger.filter((r) => r.storeHit);
    const paid = ledger.filter((r) => !r.storeHit);
    assert.equal(paid.length, 1);
    assert.equal(hits.length, 99);
    assert.equal(paid[0]?.providerCostUsd, 0.01);
    assert.ok(hits.every((r) => r.providerCostUsd === 0));
    assert.ok(hits.every((r) => r.customerCreditsCharged >= 1));
    assert.ok((hits[0]?.grossMarginUsd ?? 0) > (paid[0]?.grossMarginUsd ?? 0) - 1e-12);
    assert.ok(ledger.every((r) => r.customerId && r.noroApiKeyId && r.endpoint && r.timestamp && r.createdAt));
    assert.ok(ledger.every((r) => typeof r.grossMarginPercent === "number" || r.grossMarginPercent === null));
  });

  it("does not fabricate Apollo results when the plan blocks discovery", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("apollo@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const apollo = { n: 0 };
    const cs = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([apolloBlocked(apollo), coresignalCollect(cs)]),
    });
    const res = await gw.handle({
      apiKey: key.plaintextOnce!,
      category: "companies",
      action: "search",
      input: { q: "OpenAI" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    const availability = res.data.availability as Array<{ source: string; status: string }>;
    assert.ok(availability.some((a) => a.source === "apollo" && (a.status === "plan_blocked" || a.status === "confirm_required")));
    assert.equal(apollo.n, 0, "Apollo must not be called without confirmPaid");
    assert.equal(Array.isArray(res.data.companies), true);
    assert.equal(typeof res.data.note, "string");
    assert.match(String(res.data.note), /No bulk enrichment/);
  });
});
