import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { operatorAlerts } from "./alerts";
import { capabilityByPath } from "./catalog";
import { resolveFromStore } from "./engine";
import { createGateway } from "./gateway";
import { quoteAcquisition, PRICING_POLICY } from "./pricing";
import { createPaidSimProvider } from "./providers/paid-sim";
import { createStaticFxFallback } from "./providers/fx";
import { ProviderRouter } from "./router";
import { resolveAutoSources, runUniversalSearch } from "./search";
import { buildSourceRegistry, deferredSources, liveSources, metaStatus } from "./source-registry";
import { createMemoryStore } from "./store";
import type { DataProvider, ProviderFetchResult } from "./types";

function okFx(): ProviderFetchResult {
  return {
    ok: true,
    raw: {},
    normalized: {
      fields: {
        base: { provenance: "raw", value: "EUR" },
        date: { provenance: "raw", value: "2026-09-04" },
        rates: { provenance: "raw", value: { USD: 1.1 } },
        source: { provenance: "raw", value: "ECB statistics" },
      },
    },
    costUsd: 0.00001,
    costKind: "ASSUMPTION",
  };
}

function mockFx(): DataProvider {
  return {
    id: "frankfurter-ecb",
    capabilityId: "fx.latest",
    supports: (action) => action === "latest" || action === "convert",
    estimateCost: () => ({ amountUsd: 0.00001, kind: "ASSUMPTION", note: "test" }),
    async fetch() {
      return okFx();
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: 1, errors: 0 }),
  };
}

async function seeded(email = "commercial@example.com") {
  const store = createMemoryStore();
  const account = await store.createAccount(email);
  await entitleTestAccount(store, account.id, "api");
  const key = await store.issueKey(account.id, "test", ["*"]);
  return { store, account, secret: key.plaintextOnce! };
}

describe("SourceRegistry", () => {
  it("declares LIVE sources GREEN/YELLOW and deferred networks honestly", () => {
    const rows = buildSourceRegistry({});
    assert.ok(rows.every((r) => r.normalizerVersion && r.storagePolicy && r.redistributionPolicy));
    assert.ok(rows.every((r) => r.status && typeof r.credentialAvailable === "boolean"));
    assert.equal(rows.find((r) => r.endpoint === "fx.latest")?.historicalTrackingAllowed, true);
    assert.equal(rows.find((r) => r.source === "youtube")?.historicalTrackingAllowed, false);
    assert.equal(rows.find((r) => r.endpoint === "intel.trends")?.status, "LIVE");
    assert.equal(rows.find((r) => r.endpoint === "fx.latest")?.availability, "GREEN");
    assert.equal(rows.find((r) => r.endpoint === "youtube.search")?.availability, "CREDENTIAL_BLOCKED");
    assert.equal(rows.find((r) => r.source === "reddit")?.notes.includes("DEFERRED"), true);
    assert.equal(rows.find((r) => r.source === "tiktok")?.notes.includes("DEFERRED_PROVIDER_VERIFICATION"), true);
    assert.equal(rows.find((r) => r.source === "x")?.notes.includes("DEFERRED_PAID_PROVIDER"), true);
    assert.equal(metaStatus().facebook, "CREDENTIAL_BLOCKED");
    assert.ok(liveSources({}).some((r) => r.endpoint === "fx.latest"));
    assert.ok(deferredSources({}).some((r) => r.source === "reddit"));
    assert.equal(rows.find((r) => r.source === "youtube")?.redistributionPolicy, "forbidden");
  });
});

describe("cost safety + credit engine", () => {
  it("raises credits to the configured margin floor and blocks uncapped cost", () => {
    const cheap = quoteAcquisition({ catalogCredits: 1, estimatedProviderCostUsd: 0.00001 });
    assert.equal(cheap.credits, 1);
    assert.equal(cheap.negativeMargin, false);
    assert.ok((cheap.estimatedGrossMargin ?? 0) + 1e-9 >= PRICING_POLICY.marginFloorPct / 100);

    const blocked = quoteAcquisition({ catalogCredits: 1, estimatedProviderCostUsd: 1000 });
    assert.equal(blocked.negativeMargin, true);
    assert.ok(blocked.credits <= PRICING_POLICY.maxCreditsPerRequest);
  });

  it("reserves, settles, and refunds the paid-sim path without a vendor call", async () => {
    const { store, account, secret } = await seeded();
    const gw = createGateway({
      store,
      router: new ProviderRouter([createPaidSimProvider()]),
    });
    const ok = await gw.handle({
      apiKey: secret,
      category: "sim",
      action: "paid",
      input: {},
    });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.equal(ok.data.simulated, true);
    assert.equal(ok.meta.origin, "UPSTREAM");
    assert.ok((ok.meta.quote?.providerCostUsd ?? 0) > 0);
    assert.ok((ok.meta.creditsCharged ?? 0) >= 1);
    const afterOk = (await store.getAccount(account.id))!.creditBalance;
    assert.ok(afterOk < 500);

    const fail = await gw.handle({
      apiKey: secret,
      category: "sim",
      action: "paid",
      input: { fail: true },
    });
    assert.equal(fail.ok, false);
    if (fail.ok) return;
    assert.equal(fail.code, "upstream_failure");
    assert.equal((await store.getAccount(account.id))?.creditBalance, afterOk);

    const blocked = await gw.handle({
      apiKey: secret,
      category: "sim",
      action: "paid",
      input: { forceCostUsd: 1000 },
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.code, "negative_margin_block");
    assert.equal((await store.getAccount(account.id))?.creditBalance, afterOk);
  });

  it("never lets two concurrent requests overspend the last credit", async () => {
    const { store, account, secret } = await seeded("race@example.com");
    await store.forceCreditBalance(account.id, 1);
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockFx()]),
    });
    const [a, b] = await Promise.all([
      gw.handle({ apiKey: secret, category: "fx", action: "latest", input: { n: 1 } }),
      gw.handle({ apiKey: secret, category: "fx", action: "latest", input: { n: 2 } }),
    ]);
    const oks = [a, b].filter((r) => r.ok);
    const denied = [a, b].filter((r) => !r.ok && r.code === "insufficient_credits");
    assert.equal(oks.length, 1);
    assert.equal(denied.length, 1);
    assert.equal((await store.getAccount(account.id))?.creditBalance, 0);
  });

  it("replays idempotent paid requests without a second debit", async () => {
    const { store, account, secret } = await seeded("idem@example.com");
    const gw = createGateway({
      store,
      router: new ProviderRouter([createPaidSimProvider()]),
    });
    const first = await gw.handle({
      apiKey: secret,
      category: "sim",
      action: "paid",
      input: {},
      idempotencyKey: "idem-1",
    });
    const bal = (await store.getAccount(account.id))!.creditBalance;
    const second = await gw.handle({
      apiKey: secret,
      category: "sim",
      action: "paid",
      input: {},
      idempotencyKey: "idem-1",
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal((await store.getAccount(account.id))?.creditBalance, bal);
  });
});

describe("universal search", () => {
  it("AUTO routes to entity and never includes deferred social networks", () => {
    const auto = resolveAutoSources("OpenAI", {});
    assert.deepEqual(auto, ["entity"]);
    assert.equal(auto.includes("reddit"), false);
    assert.equal(auto.includes("youtube"), false);
    assert.ok(resolveAutoSources("https://example.com", {}).includes("web"));
    assert.ok(resolveAutoSources("USD", {}).includes("fx"));
  });

  it("dedupes hits and lists blocked sources without fabricating them", async () => {
    const store = createMemoryStore();
    const router = new ProviderRouter([mockFx(), createStaticFxFallback({ USD: 1.1 })]);
    const spec = capabilityByPath("search", "multi")!;
    const result = await runUniversalSearch({
      spec,
      input: { query: "USD", sources: ["fx", "fx", "reddit"] },
      router,
      data: store.data,
      resolve: resolveFromStore,
    });
    assert.equal(result.result.ok, true);
    if (!result.result.ok) return;
    const data = Object.fromEntries(
      Object.entries(result.result.normalized.fields).map(([k, v]) => [k, v.value]),
    );
    const results = data.results as Array<{ source: string }>;
    assert.equal(results.filter((r) => r.source === "fx").length, 1);
    const unavailable = data.unavailable as Array<{ source: string }>;
    assert.ok(unavailable.some((u) => u.source === "reddit"));
    assert.equal(result.origin, "SEARCH");
  });
});

describe("unified HTTP envelope", () => {
  it("exposes request_id, origin, credits_used, and credits_remaining", async () => {
    const { store, secret } = await seeded("envelope@example.com");
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockFx()]),
    });
    const res = await gw.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.match(res.requestId, /^req_/);
    assert.equal(res.meta.origin, "REFRESH");
    assert.equal(res.meta.credits_used, 1);
    assert.equal(typeof res.meta.credits_remaining, "number");
    assert.ok(res.meta.freshness);
    assert.ok(res.fieldProvenance);
  });
});

describe("operator alerts", () => {
  it("flags negative-margin usage and missing YouTube credentials", () => {
    const alerts = operatorAlerts({
      usage: [
        {
          id: "use_1",
          accountId: "acct",
          keyId: "key",
          endpoint: "sim.paid",
          provider: "paid-sim",
          credits: 1,
          cogsUsd: 5,
          latencyMs: 1,
          cacheHit: false,
          status: "ok",
          createdAt: new Date().toISOString(),
        },
      ],
      economics: {
        customer_requests: 1,
        provider_requests: 1,
        store_hits: 0,
        cache_hit_ratio: 0,
        quota_units: 0,
        measured_provider_cost_usd: 5,
        measured_provider_cost_kind: "ASSUMPTION",
        credits_charged: 1,
        revenue_estimate_usd: 0.0009,
        gross_margin_estimate: -1,
        byProvider: [],
      },
      env: {},
    });
    assert.ok(alerts.some((a) => a.kind === "negative_margin_request"));
    assert.ok(alerts.some((a) => a.kind === "credential_failure" && a.source === "youtube"));
  });
});
