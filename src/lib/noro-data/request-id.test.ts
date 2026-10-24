import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGateway } from "./gateway";
import { resolveRequestId, handleV1Post } from "./http";
import { handleIntelligence } from "./intelligence-http";
import { ProviderRouter } from "./router";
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

describe("request id correlation", () => {
  it("resolveRequestId keeps middleware UUID and mints req_* otherwise", () => {
    const uuid = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
    assert.equal(resolveRequestId(uuid), uuid);
    assert.equal(resolveRequestId("req_deadbeef"), "req_deadbeef");
    assert.match(resolveRequestId(null), /^req_/);
    assert.match(resolveRequestId("bad id with spaces"), /^req_/);
  });

  it("gateway echoes clientRequestId on unauthorized and success", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("corr@example.com");
    await entitleTestAccount(store, account.id, "api");
    const issued = await store.issueKey(account.id, "corr", ["*"]);
    const gw = createGateway({ store, router: new ProviderRouter([mockFx()]) });
    const mid = "11111111-2222-3333-4444-555555555555";

    const denied = await gw.handle({
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
      clientRequestId: mid,
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.requestId, mid);

    const ok = await gw.handle({
      apiKey: issued.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
      clientRequestId: mid,
    });
    assert.equal(ok.ok, true, JSON.stringify(ok));
    assert.equal(ok.requestId, mid);
  });

  it("handleV1Post and intelligence unauthorized share x-request-id", async () => {
    const mid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const v1 = await handleV1Post({
      authorization: "Bearer noro_dead",
      category: "fx",
      action: "latest",
      rawBody: JSON.stringify({ base: "EUR" }),
      clientRequestId: mid,
    });
    assert.equal(v1.status, 401);
    assert.equal(v1.body.requestId, mid);
    assert.equal(v1.body.request_id, mid);

    const store = createMemoryStore();
    const intel = await handleIntelligence({
      store,
      authorization: null,
      method: "GET",
      resource: "ask",
      input: {},
      clientRequestId: mid,
    });
    assert.equal(intel.status, 401);
    assert.equal(intel.body.requestId, mid);
    assert.equal(intel.body.request_id, mid);
  });
});
