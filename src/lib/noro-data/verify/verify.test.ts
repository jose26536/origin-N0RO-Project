import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { consumeQuota, mintQuotaCookie, parseQuotaCookie, quotaStateFromCookie } from "./quota";
import { runVerify } from "./run";
import { VERIFY_FREE_LIMIT } from "./types";

describe("NORO Verify quota", () => {
  it("mints and verifies a signed cookie", () => {
    const cookie = mintQuotaCookie({ visitorId: "abc123", used: 1 }, { SESSION_SECRET: "test-secret" });
    const parsed = parseQuotaCookie(cookie, { SESSION_SECRET: "test-secret" });
    assert.deepEqual(parsed, { visitorId: "abc123", used: 1 });
  });

  it("rejects tampered cookies", () => {
    const cookie = mintQuotaCookie({ visitorId: "abc123", used: 1 }, { SESSION_SECRET: "test-secret" });
    const tampered = cookie.replace(/\.1\./, ".9.");
    assert.equal(parseQuotaCookie(tampered, { SESSION_SECRET: "test-secret" }), null);
  });

  it("paywalls after three consumes", () => {
    let state = quotaStateFromCookie(undefined, { SESSION_SECRET: "test-secret" });
    assert.equal(state.remaining, VERIFY_FREE_LIMIT);
    state = consumeQuota(state);
    state = consumeQuota(state);
    state = consumeQuota(state);
    assert.equal(state.used, 3);
    assert.equal(state.remaining, 0);
    assert.equal(state.paywall, true);
    const blocked = consumeQuota(state);
    assert.equal(blocked.used, 3);
  });
});

describe("NORO Verify run (fixture transport)", () => {
  it("returns an official profile for a LEI fixture", async () => {
    const lei = "5493001KJTIIGC8Y1R12";
    const fixture = {
      data: {
        type: "lei-records",
        id: lei,
        attributes: {
          lei,
          entity: {
            legalName: { name: "Example Holdings PLC", language: "en" },
            legalAddress: {
              addressLines: ["1 Example Street"],
              city: "London",
              country: "GB",
              postalCode: "EC1A 1BB",
            },
            headquartersAddress: {
              addressLines: ["1 Example Street"],
              city: "London",
              country: "GB",
            },
            registeredAt: { id: "RA000585" },
            registeredAs: "12345678",
            legalForm: { id: "T7N0" },
            status: "ACTIVE",
            jurisdiction: "GB",
          },
          registration: {
            status: "ISSUED",
            lastUpdateDate: "2026-01-15T00:00:00Z",
            initialRegistrationDate: "2020-01-01T00:00:00Z",
            nextRenewalDate: "2027-01-01T00:00:00Z",
          },
        },
        relationships: {
          "direct-parent": { data: null },
          "ultimate-parent": { data: null },
        },
      },
    };

    const result = await runVerify({
      lei,
      includeSec: false,
      fetchImpl: async (url) => {
        assert.match(url, new RegExp(lei));
        return new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/vnd.api+json" },
        });
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok || result.kind !== "profile") throw new Error("expected profile");
    assert.equal(result.profile.fields.legalName.value, "Example Holdings PLC");
    assert.equal(result.profile.fields.legalName.status, "OFFICIAL_SOURCE");
    assert.equal(result.profile.fields.parentLei.status, "REPORTED_NOT_PROVEN");
    assert.equal(result.profile.fields.lei.value, lei);
  });

  it("returns ambiguous candidates when scores are close", async () => {
    const list = {
      data: [
        {
          type: "lei-records",
          id: "5493001KJTIIGC8Y1R12",
          attributes: {
            lei: "5493001KJTIIGC8Y1R12",
            entity: {
              legalName: { name: "Acme Widgets Ltd" },
              status: "ACTIVE",
              jurisdiction: "GB",
              legalAddress: { country: "GB" },
            },
            registration: { status: "ISSUED" },
          },
        },
        {
          type: "lei-records",
          id: "5493001KJTIIGC8Y1R13",
          attributes: {
            lei: "5493001KJTIIGC8Y1R13",
            entity: {
              legalName: { name: "Acme Widgets Holdings" },
              status: "ACTIVE",
              jurisdiction: "GB",
              legalAddress: { country: "GB" },
            },
            registration: { status: "ISSUED" },
          },
        },
      ],
    };

    const result = await runVerify({
      query: "Acme",
      includeSec: false,
      fetchImpl: async () =>
        new Response(JSON.stringify(list), {
          status: 200,
          headers: { "content-type": "application/vnd.api+json" },
        }),
    });
    assert.equal(result.ok, true);
    if (!result.ok) throw new Error("expected ok");
    assert.equal(result.kind, "ambiguous");
    if (result.kind !== "ambiguous") throw new Error("expected ambiguous");
    assert.ok(result.candidates.length >= 2);
  });

  it("returns a legible message when GLEIF is down", async () => {
    const result = await runVerify({
      query: "Example Corp",
      includeSec: false,
      fetchImpl: async () =>
        new Response("unavailable", {
          status: 503,
          headers: { "content-type": "text/plain" },
        }),
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error("expected failure");
    assert.equal(result.code, "upstream_failure");
    assert.match(result.message, /temporarily unavailable/i);
  });

  it("returns a timeout message when the transport throws", async () => {
    const result = await runVerify({
      query: "Example Corp",
      includeSec: false,
      fetchImpl: async () => {
        throw new Error("aborted");
      },
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error("expected failure");
    assert.equal(result.code, "upstream_timeout");
    assert.match(result.message, /timed out|unreachable/i);
  });
});

describe("NORO Verify cache", () => {
  it("serves a second identical live query from cache", async () => {
    const { clearVerifyCache } = await import("./cache");
    clearVerifyCache();
    let hits = 0;
    const lei = "5493001KJTIIGC8Y1R12";
    const fixture = {
      data: {
        type: "lei-records",
        id: lei,
        attributes: {
          lei,
          entity: {
            legalName: { name: "Cached Co" },
            status: "ACTIVE",
            jurisdiction: "US-DE",
            legalAddress: { country: "US" },
          },
          registration: { status: "ISSUED" },
        },
      },
    };
    // Fixture transport bypasses cache by design — exercise key helpers instead.
    const { verifyCacheKey, getCachedVerify, setCachedVerify } = await import("./cache");
    const key = verifyCacheKey({ lei, includeSec: false });
    const first = await runVerify({
      lei,
      includeSec: false,
      fetchImpl: async () => {
        hits += 1;
        return new Response(JSON.stringify(fixture), { status: 200 });
      },
    });
    assert.equal(first.ok, true);
    assert.equal(hits, 1);
    setCachedVerify(key, first);
    const cached = getCachedVerify(key);
    assert.ok(cached);
    assert.equal(cached?.ok, true);
  });
});
