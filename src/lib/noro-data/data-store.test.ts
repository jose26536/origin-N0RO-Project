import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGateway } from "./gateway";
import { SOURCE_LICENSES } from "./licensing";
import { ProviderRouter } from "./router";
import { createMemoryStore } from "./store";
import type { DataProvider, ProviderFetchResult } from "./types";

function fxProvider(counter: { n: number }): DataProvider {
  return {
    id: "frankfurter-ecb",
    capabilityId: "fx.latest",
    supports: (action) => action === "latest" || action === "convert",
    estimateCost: () => ({ amountUsd: 0.00001, kind: "ASSUMPTION", note: "t" }),
    async fetch() {
      counter.n += 1;
      const result: ProviderFetchResult = {
        ok: true,
        raw: { USD: 1.1 },
        normalized: {
          fields: {
            base: { provenance: "raw", value: "EUR" },
            date: { provenance: "raw", value: "2026-09-16" },
            rates: { provenance: "raw", value: { USD: 1.1 } },
            source: { provenance: "raw", value: "ECB statistics" },
          },
        },
        costUsd: 0.00001,
        costKind: "ASSUMPTION",
      };
      return result;
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: counter.n, errors: 0 }),
  };
}

describe("NORO Data Store reuse", () => {
  it("classifies social sources as unverified/blocked", () => {
    assert.equal(SOURCE_LICENSES.reddit.legal, "LEGAL_TERMS_UNVERIFIED");
    assert.equal(SOURCE_LICENSES.youtube.classification, "YELLOW");
    assert.equal(SOURCE_LICENSES.x.classification, "RED");
    assert.equal(SOURCE_LICENSES["frankfurter-ecb"].classification, "GREEN");
    assert.equal(SOURCE_LICENSES["noro-fetch"].redistributionPermitted, false);
  });

  it("serves customer B from the store after customer A acquired FX", async () => {
    const store = createMemoryStore();
    const a = await store.createAccount("a-store@example.com");
    await entitleTestAccount(store, a.id, "api");
    const b = await store.createAccount("b-store@example.com");
    await entitleTestAccount(store, b.id, "api");
    const keyA = await store.issueKey(a.id, "a", ["*"]);
    const keyB = await store.issueKey(b.id, "b", ["*"]);
    const counter = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([fxProvider(counter)]),
    });
    const first = await gw.handle({
      apiKey: keyA.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    const second = await gw.handle({
      apiKey: keyB.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (first.ok) assert.equal(first.meta.origin, "REFRESH");
    if (second.ok) assert.equal(second.meta.origin, "STORE_HIT");
    assert.equal(counter.n, 1);
    assert.equal((await store.getAccount(a.id))?.creditBalance, 499);
    assert.equal((await store.getAccount(b.id))?.creditBalance, 499);
    const stats = await store.data.providerStats();
    assert.equal(stats.fetches, 1);
    assert.ok(stats.storeHits >= 1);
  });

  it("single-flights 100 concurrent customers into one upstream fetch", async () => {
    const store = createMemoryStore();
    const counter = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([fxProvider(counter)]),
    });
    const secrets = await Promise.all(
      Array.from({ length: 100 }, async (_, i) => {
        const account = await store.createAccount(`race-${i}@example.com`);
        await entitleTestAccount(store, account.id, "api");
        const key = await store.issueKey(account.id, "k", ["*"]);
        return key.plaintextOnce!;
      }),
    );
    const results = await Promise.all(
      secrets.map((apiKey) =>
        gw.handle({
          apiKey,
          category: "fx",
          action: "latest",
          input: { base: "EUR" },
        }),
      ),
    );
    assert.equal(results.every((r) => r.ok), true);
    assert.equal(counter.n, 1);
    const stats = await store.data.providerStats();
    assert.equal(stats.fetches, 1);
    assert.ok(stats.storeHits + stats.coalesced >= 99);
  });

  it("content.search does not claim social sources", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("search@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const gw = createGateway({
      store,
      router: new ProviderRouter([fxProvider({ n: 0 })]),
    });
    await gw.handle({
      apiKey: key.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    const search = await gw.handle({
      apiKey: key.plaintextOnce!,
      category: "content",
      action: "search",
      input: { q: "EUR", sources: "web,reddit,youtube" },
    });
    assert.equal(search.ok, true);
    if (!search.ok) return;
    const unavailable = search.data.unavailable as Array<{ source: string; status: string }>;
    assert.ok(unavailable.some((u) => u.source === "reddit"));
    const yt = unavailable.find((u) => u.source === "youtube");
    assert.ok(yt);
    assert.equal(yt?.status, "provider_unconfigured");
    const results = search.data.results as Array<{ type: string }>;
    assert.ok(results.some((r) => r.type === "fx.latest"));
  });
});
