import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { createGateway } from "./gateway";
import { handleV1Post } from "./http";
import { ProviderRouter } from "./router";
import { getRuntime, resetRuntime } from "./runtime";
import { createMemoryStore, getStore, resetStore } from "./store";
import { assertPublicHttpUrl } from "./ssrf";
import { createNoroFetchProvider } from "./providers/web";
import type { DataProvider, ProviderFetchResult } from "./types";

function okFx(): ProviderFetchResult {
  return {
    ok: true,
    raw: {},
    normalized: {
      fields: {
        base: { provenance: "raw", value: "EUR" },
        rates: { provenance: "raw", value: { USD: 1.1 } },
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
    estimateCost: () => ({ amountUsd: 0, kind: "ASSUMPTION", note: "test" }),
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

async function issueHttpKey(email = "http@example.com") {
  const store = getStore();
  const account = await store.createAccount(email);
  await entitleTestAccount(store, account.id, "api");
  const issued = await store.issueKey(account.id, "primary", ["*"]);
  return { store, account, secret: issued.plaintextOnce!, key: issued };
}

describe("NORO Data V1 HTTP + security", () => {
  beforeEach(() => {
    resetStore();
    resetRuntime();
  });

  it("rejects missing, malformed, and revoked keys over the HTTP adapter", async () => {
    const { store, secret, key } = await issueHttpKey();
    assert.match(secret, /^noro_[a-f0-9]+$/);

    const missing = await handleV1Post({
      authorization: null,
      category: "fx",
      action: "latest",
      rawBody: "{}",
    });
    assert.equal(missing.status, 401);

    const fake = await handleV1Post({
      authorization: "Bearer noro_deadbeef",
      category: "fx",
      action: "latest",
      rawBody: "{}",
    });
    assert.equal(fake.status, 401);

    const malformed = await handleV1Post({
      authorization: "Basic abc",
      category: "fx",
      action: "latest",
      rawBody: "{}",
    });
    assert.equal(malformed.status, 401);

    await store.revokeKey(key.accountId, key.id);
    const revoked = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "fx",
      action: "latest",
      rawBody: "{}",
    });
    assert.equal(revoked.status, 401);
    assert.equal((revoked.body as { code?: string }).code, "unauthorized");
    assert.equal(JSON.stringify(revoked.body).includes(secret), false);
  });

  it("isolates two accounts and rotates a key", async () => {
    const store = createMemoryStore();
    const a = await store.createAccount("a@example.com");
    await entitleTestAccount(store, a.id, "api");
    const b = await store.createAccount("b@example.com");
    await entitleTestAccount(store, b.id, "api");
    const keyA = await store.issueKey(a.id, "a", ["*"]);
    const keyB = await store.issueKey(b.id, "b", ["*"]);
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockFx()]),
    });
    const fromA = await gw.handle({
      apiKey: keyA.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(fromA.ok, true);
    assert.equal((await store.getAccount(a.id))?.creditBalance, 499);
    assert.equal((await store.getAccount(b.id))?.creditBalance, 500);

    const stolen = await gw.handle({
      apiKey: keyA.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { n: 1 },
    });
    assert.equal(stolen.ok, true);
    assert.equal((await store.getAccount(b.id))?.creditBalance, 500);

    const previousSecret = keyA.plaintextOnce!;
    const rotated = await store.rotateKey(a.id, keyA.id);
    assert.ok(rotated?.plaintextOnce);
    const oldRejected = await gw.handle({
      apiKey: previousSecret,
      category: "fx",
      action: "latest",
      input: {},
    });
    assert.equal(oldRejected.ok, false);
    const newOk = await gw.handle({
      apiKey: rotated!.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { n: 2 },
    });
    assert.equal(newOk.ok, true);
    assert.ok(keyB.plaintextOnce);
  });

  it("rejects oversized and malformed JSON bodies", async () => {
    const { secret } = await issueHttpKey("body@example.com");
    const huge = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "fx",
      action: "latest",
      rawBody: "x".repeat(40_000),
    });
    assert.equal(huge.status, 413);

    const declared = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "fx",
      action: "latest",
      rawBody: "{}",
      contentLength: 99_000,
    });
    assert.equal(declared.status, 413);

    const bad = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "fx",
      action: "latest",
      rawBody: "[",
    });
    assert.equal(bad.status, 400);
  });

  it("returns 402 when credits are exhausted", async () => {
    const { store, account, secret } = await issueHttpKey("quota@example.com");
    await store.forceCreditBalance(account.id, 0);
    const res = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "fx",
      action: "latest",
      rawBody: '{"base":"EUR"}',
    });
    assert.equal(res.status, 402);
    assert.equal((res.body as { code?: string }).code, "insufficient_credits");
  });

  it("blocks private IPs, file URLs, and redirect-to-private SSRF", async () => {
    await assert.rejects(() => assertPublicHttpUrl("file:///etc/passwd"), /http/);
    await assert.rejects(() => assertPublicHttpUrl("ftp://example.com/"), /http/);
    await assert.rejects(() => assertPublicHttpUrl("javascript:alert(1)"), /http|valid/);
    await assert.rejects(
      () => assertPublicHttpUrl("http://169.254.169.254/latest/meta-data"),
      /Private IP/,
    );
    await assert.rejects(() => assertPublicHttpUrl("http://10.0.0.8/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://192.168.1.1/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://172.16.0.1/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://[fc00::1]/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://[fe80::1]/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://[::1]/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://[::ffff:127.0.0.1]/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://[fd12:3456:789a:1::1]/"), /Private IP/);
    await assert.rejects(() => assertPublicHttpUrl("http://2130706433/"), /not allowed/);
    await assert.rejects(() => assertPublicHttpUrl("http://0x7f000001/"), /not allowed/);
    await assert.rejects(() => assertPublicHttpUrl("http://127.1/"), /not allowed/);
    await assert.rejects(() => assertPublicHttpUrl("http://localhost/"), /not allowed/);
    await assert.rejects(() => assertPublicHttpUrl("http://localtest.me/"), /private|not allowed/i);
    await assert.rejects(
      () => assertPublicHttpUrl("http://user:pass@example.com/"),
      /credentials/,
    );

    const web = createNoroFetchProvider({
      skipDns: true,
      fetchImpl: async (url) => {
        if (url.includes("example.com/start")) {
          return new Response(null, {
            status: 302,
            headers: { location: "http://127.0.0.1/secret" },
          });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const redirected = await web.fetch({
      action: "extract",
      url: "https://example.com/start",
    });
    assert.equal(redirected.ok, false);
    if (!redirected.ok) assert.equal(redirected.code, "unsafe_url");
  });

  it("maps upstream HTTP failures without leaking secrets", async () => {
    const store = getStore();
    const account = await store.createAccount("up@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const secret = key.plaintextOnce!;
    const statuses = [401, 429, 500] as const;
    for (const status of statuses) {
      const web = createNoroFetchProvider({
        skipDns: true,
        fetchImpl: async () => new Response("nope", { status }),
      });
      const routed = new ProviderRouter([web]);
      const gw = createGateway({ store, router: routed });
      const res = await gw.handle({
        apiKey: secret,
        category: "web",
        action: "extract",
        input: { url: "https://example.com/page" },
      });
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.code, "upstream_failure");
        assert.match(res.message, new RegExp(`target_http_${status}`));
        assert.equal(res.fabricated, false);
        assert.equal(JSON.stringify(res).includes(secret), false);
        assert.equal(JSON.stringify(res).toLowerCase().includes("ipinfo"), false);
      }
    }
  });

  it("treats extract timeouts as fail-closed upstream errors", async () => {
    const store = getStore();
    const account = await store.createAccount("timeout@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const web = createNoroFetchProvider({
      skipDns: true,
      fetchImpl: async () => {
        throw Object.assign(new Error("The operation was aborted due to timeout"), {
          name: "TimeoutError",
        });
      },
    });
    const res = await createGateway({ store, router: new ProviderRouter([web]) }).handle({
      apiKey: key.plaintextOnce!,
      category: "web",
      action: "extract",
      input: { url: "https://example.com/slow" },
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "upstream_failure");
      assert.equal(res.fabricated, false);
    }
  });

  it("returns 429 when the per-key rate limit is exceeded", async () => {
    const { secret } = await issueHttpKey("ratelimit@example.com");
    let limited = false;
    for (let i = 0; i < 62; i += 1) {
      const res = await handleV1Post({
        authorization: `Bearer ${secret}`,
        category: "fx",
        action: "latest",
        rawBody: `{"i":${i}}`,
      });
      if (res.status === 429) {
        limited = true;
        assert.equal((res.body as { code?: string }).code, "rate_limited");
        break;
      }
    }
    assert.equal(limited, true);
  });

  it("fails closed on localhost extract over the HTTP adapter", async () => {
    const { secret } = await issueHttpKey("ssrf-http@example.com");
    const res = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "web",
      action: "extract",
      rawBody: JSON.stringify({ url: "http://127.0.0.1/" }),
    });
    assert.equal(res.status, 400);
    assert.equal((res.body as { ok?: boolean }).ok, false);
    assert.equal((res.body as { fabricated?: boolean }).fabricated, false);
  });

  it("does not serve deferred geo.lookup", async () => {
    const { secret } = await issueHttpKey("geo@example.com");
    const res = await handleV1Post({
      authorization: `Bearer ${secret}`,
      category: "geo",
      action: "lookup",
      rawBody: '{"ip":"1.1.1.1"}',
    });
    assert.equal(res.status, 400);
    assert.equal((res.body as { code?: string }).code, "capability_not_served");
  });
});

describe("NORO Data live Frankfurter", () => {
  it("fetches a real ECB-attributed rate table", async () => {
    resetStore();
    resetRuntime();
    const store = getStore();
    const account = await store.createAccount("live@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "live", ["*"]);
    const runtime = getRuntime();
    const res = await runtime.gateway.handle({
      apiKey: key.plaintextOnce!,
      category: "fx",
      action: "latest",
      input: { base: "EUR" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.meta.provider, "frankfurter-ecb");
    assert.equal(typeof res.data.date, "string");
    assert.equal(res.data.base, "EUR");
    const rates = res.data.rates as Record<string, number>;
    assert.ok(rates && typeof rates.USD === "number");
    const usage = await store.listAllUsage();
    assert.equal(usage.at(-1)?.status, "ok");
  });

  it("converts EUR to USD against live ECB rates", async () => {
    resetStore();
    resetRuntime();
    const store = getStore();
    const account = await store.createAccount("convert@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "live", ["*"]);
    const res = await handleV1Post({
      authorization: `Bearer ${key.plaintextOnce}`,
      category: "fx",
      action: "convert",
      rawBody: JSON.stringify({ base: "EUR", quote: "USD", amount: 10 }),
    });
    assert.equal(res.status, 200);
    const body = res.body as {
      ok: boolean;
      data?: { converted?: number; source?: string };
      meta?: { creditBalance?: number };
    };
    assert.equal(body.ok, true);
    assert.equal(typeof body.data?.converted, "number");
    assert.equal(body.data?.source, "ECB statistics");
    assert.equal(body.meta?.creditBalance, 499);
    assert.equal((await store.getAccount(account.id))?.creditBalance, 499);
  });

  it("extracts live public HTML from example.com", async () => {
    resetStore();
    resetRuntime();
    const store = getStore();
    const account = await store.createAccount("web@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "live", ["*"]);
    const res = await handleV1Post({
      authorization: `Bearer ${key.plaintextOnce}`,
      category: "web",
      action: "extract",
      rawBody: JSON.stringify({ url: "https://example.com" }),
    });
    assert.equal(res.status, 200);
    const body = res.body as {
      ok: boolean;
      data?: { text?: string; title?: string };
      meta?: { provider?: string };
    };
    assert.equal(body.ok, true);
    assert.equal(body.meta?.provider, "noro-fetch");
    assert.ok(String(body.data?.text ?? "").length > 20);
  });
});
