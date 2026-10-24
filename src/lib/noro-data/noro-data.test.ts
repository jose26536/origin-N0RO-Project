import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGateway } from "./gateway";
import { computePriority } from "./scoring";
import { CANDIDATES, capabilityByPath } from "./catalog";
import { createMemoryStore } from "./store";
import { ProviderRouter } from "./router";
import { createStaticFxFallback } from "./providers/fx";
import { createNoroFetchProvider } from "./providers/web";
import { htmlToText, extractMetadata } from "./html";
import { assertPublicHttpUrl } from "./ssrf";
import type { DataProvider, ProviderFetchResult } from "./types";

function provider(opts: {
  id: string;
  action: string;
  result: ProviderFetchResult | (() => ProviderFetchResult);
}): DataProvider {
  let requests = 0;
  let errors = 0;
  return {
    id: opts.id,
    capabilityId: "fx.latest",
    supports: (action) => action === opts.action,
    estimateCost: () => ({
      amountUsd: 0.00001,
      kind: "ASSUMPTION",
      note: "test",
    }),
    async fetch() {
      requests += 1;
      const result =
        typeof opts.result === "function" ? opts.result() : opts.result;
      if (!result.ok) errors += 1;
      return result;
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests, errors }),
  };
}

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
        inferredSample: { provenance: "inferred", value: "not-from-upstream" },
      },
    },
    costUsd: 0.00001,
    costKind: "ASSUMPTION",
  };
}

function fail(code = "upstream_failure"): ProviderFetchResult {
  return {
    ok: false,
    code,
    message: "provider failed",
    retryable: true,
  };
}

async function seeded() {
  const store = createMemoryStore();
  const account = await store.createAccount("dev@example.com");
  await entitleTestAccount(store, account.id, "api");
  const key = await store.issueKey(account.id, "test", ["*"]);
  return { store, account, secret: key.plaintextOnce! };
}

describe("priority scoring", () => {
  it("matches the v2 published formula", () => {
    const fx = CANDIDATES.find((c) => c.id === "fx.reference-rates")!;
    assert.equal(fx.priority, computePriority(fx.axes));
    assert.equal(fx.priority, 46.5);
    const search = CANDIDATES.find((c) => c.id === "search.web")!;
    assert.ok(search.priority < fx.priority);
    assert.equal(search.state, "deferred");
  });
});

describe("gateway", () => {
  it("returns a normal response and charges credits", async () => {
    const { store, account, secret } = await seeded();
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: okFx() }),
      ]),
    });
    const res = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.base, "EUR");
    assert.equal(res.fieldProvenance.base, "raw");
    assert.equal(res.fieldProvenance.inferredSample, "inferred");
    assert.equal(res.meta.creditsCharged, 1);
    assert.equal(res.meta.cached, false);
    assert.equal((await store.getAccount(account.id))?.creditBalance, 499);
  });

  it("falls back when the primary provider fails", async () => {
    const { store, secret } = await seeded();
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: fail() }),
        createStaticFxFallback({ USD: 1.17 }),
      ]),
    });
    const res = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.meta.provider, "ecb-xml");
    assert.deepEqual(res.data.rates, { USD: 1.17 });
  });

  it("never fabricates data when both providers are down", async () => {
    const { store, secret } = await seeded();
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: fail() }),
        createStaticFxFallback({ USD: 1 }, true),
      ]),
    });
    const res = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(res.ok, false);
    if (res.ok) return;
    assert.equal(res.fabricated, false);
    assert.ok(res.code === "upstream_failure" || res.code === "providers_down");
  });

  it("enforces per-key rate limits", async () => {
    const { store, secret } = await seeded();
    const spec = capabilityByPath("fx", "latest")!;
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: okFx() }),
      ]),
    });
    let limited = false;
    for (let i = 0; i < spec.rateLimitPerMinute + 2; i += 1) {
      const res = await gateway.handle({
        apiKey: secret,
        category: "fx",
        action: "latest",
        input: { i },
      });
      if (!res.ok && res.code === "rate_limited") limited = true;
    }
    assert.equal(limited, true);
  });

  it("meters customer credits on store hits but does not re-fetch upstream", async () => {
    const { store, account, secret } = await seeded();
    let fetches = 0;
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({
          id: "frankfurter-ecb",
          action: "latest",
          result: () => {
            fetches += 1;
            return okFx();
          },
        }),
      ]),
    });
    const first = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    const second = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (first.ok) assert.equal(first.meta.origin, "REFRESH");
    if (second.ok) {
      assert.equal(second.meta.cached, true);
      assert.equal(second.meta.origin, "STORE_HIT");
      assert.equal(second.meta.creditsCharged, 1);
    }
    assert.equal(fetches, 1);
    assert.equal((await store.getAccount(account.id))?.creditBalance, 498);
    const stats = await store.data.providerStats();
    assert.equal(stats.fetches, 1);
    assert.ok(stats.storeHits >= 1);
  });

  it("records assumed COGS on success", async () => {
    const { store, secret } = await seeded();
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: okFx() }),
      ]),
    });
    await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    const usage = await store.listAllUsage();
    assert.equal(usage[0]?.cogsUsd, 0.00001);
    assert.equal(usage[0]?.status, "ok");
  });

  it("honors the kill switch", async () => {
    const { store, secret } = await seeded();
    await store.setKill("fx.latest", true);
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: okFx() }),
      ]),
    });
    const res = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: {},
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, "kill_switch");
  });

  it("rejects unknown API keys", async () => {
    const store = createMemoryStore();
    const gateway = createGateway({
      store,
      router: new ProviderRouter([]),
    });
    const res = await gateway.handle({
      apiKey: "nd_sandbox_nope",
      category: "fx",
      action: "latest",
      input: {},
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, "unauthorized");
  });

  it("returns insufficient_credits instead of serving for free", async () => {
    const { store, account, secret } = await seeded();
    await store.forceCreditBalance(account.id, 0);
    const gateway = createGateway({
      store,
      router: new ProviderRouter([
        provider({ id: "frankfurter-ecb", action: "latest", result: okFx() }),
      ]),
    });
    const res = await gateway.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: {},
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, "insufficient_credits");
  });
});

describe("frankfurter v2 parser", () => {
  it("maps row arrays into a rates object", async () => {
    const { createFrankfurterProvider } = await import("./providers/fx");
    const fx = createFrankfurterProvider({
      fetchImpl: async () =>
        new Response(
          JSON.stringify([
            { date: "2026-09-04", base: "EUR", quote: "USD", rate: 1.17 },
            { date: "2026-09-04", base: "EUR", quote: "GBP", rate: 0.86 },
          ]),
          { status: 200 },
        ),
    });
    const latest = await fx.fetch({ action: "latest", base: "EUR" });
    assert.equal(latest.ok, true);
    if (!latest.ok) return;
    assert.equal(latest.normalized.fields.date?.value, "2026-09-04");
    assert.deepEqual(latest.normalized.fields.rates?.value, {
      USD: 1.17,
      GBP: 0.86,
    });
    const converted = await fx.fetch({
      action: "convert",
      base: "EUR",
      quote: "USD",
      amount: 10,
    });
    assert.equal(converted.ok, true);
    if (!converted.ok) return;
    assert.equal(converted.normalized.fields.converted?.value, 11.7);
  });
});

describe("html extract", () => {
  it("strips scripts and returns visible text", () => {
    const text = htmlToText(
      "<html><script>alert(1)</script><p>Hello <b>world</b></p></html>",
    );
    assert.equal(text.includes("alert"), false);
    assert.equal(text.includes("Hello world"), true);
  });

  it("reads metadata fields", () => {
    const meta = extractMetadata(
      `<html><head><title>Acme</title><meta name="description" content="Widgets"><meta property="og:title" content="OG Acme"></head></html>`,
    );
    assert.equal(meta.title, "Acme");
    assert.equal(meta.description, "Widgets");
    assert.equal(meta.ogTitle, "OG Acme");
  });
});

describe("web provider", () => {
  it("extracts text from a mocked page", async () => {
    const web = createNoroFetchProvider({
      skipDns: true,
      fetchImpl: async () =>
        new Response("<html><title>Doc</title><p>Clean text</p></html>", {
          status: 200,
        }),
    });
    const result = await web.fetch({
      action: "extract",
      url: "https://example.com/page",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.normalized.fields.title?.value, "Doc");
    assert.equal(
      String(result.normalized.fields.text?.value).includes("Clean text"),
      true,
    );
  });

  it("blocks private URLs", async () => {
    await assert.rejects(
      () => assertPublicHttpUrl("http://127.0.0.1/secret"),
      /Private IP/,
    );
    await assert.rejects(
      () => assertPublicHttpUrl("http://localhost/admin"),
      /not allowed/,
    );
  });
});
