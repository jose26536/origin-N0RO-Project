/**
 * Route hardening: public handlers, grant redeem leakage, rate limits (LOCAL).
 * Session-cookie handlers are covered by security-matrix + AuthGate Playwright
 * (Next `cookies()` requires a request scope and cannot be called from node:test).
 */

import assert from "node:assert/strict";
import { describe, it, beforeEach, afterEach } from "node:test";
import { NextRequest } from "next/server";
import {
  handleMarketplaceCatalogGet,
  handleMarketplaceDownloadRedeemPost,
} from "./http";
import {
  getMemoryMarketplaceRepository,
  resetMemoryMarketplaceRepository,
} from "./memory-repository";
import { MARKETPLACE_IMPORT_RATE_LIMIT } from "./policy";
import { checkMarketplaceRateLimit, resetMarketplaceRateLimitsForTests } from "./rate-limit";
import { setMarketplaceRepositoryForTests } from "./repository";
import { safeErrorMessageForTests } from "./http-test-helpers";

function req(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(new URL(url, "http://localhost:3010"), init);
}

describe("marketplace route hardening (LOCAL)", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-routes-${Date.now()}`;
    process.env.NORO_MARKETPLACE_STORE = "memory";
    process.env.NORO_MARKETPLACE_ALLOW_MEMORY = "1";
    delete process.env.FLY_APP_NAME;
    setMarketplaceRepositoryForTests(getMemoryMarketplaceRepository());
  });

  afterEach(() => {
    setMarketplaceRepositoryForTests(null);
  });

  it("catalog is public and does not leak secrets", async () => {
    const res = await handleMarketplaceCatalogGet(
      req("http://localhost:3010/api/noro-data/marketplace/catalog"),
    );
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(/whsec_|sk_live|password|BEGIN PRIVATE/i.test(JSON.stringify(body)), false);
  });

  it("download redeem rejects forged grant without leaking paths", async () => {
    const res = await handleMarketplaceDownloadRedeemPost(
      req("http://localhost:3010/api/noro-data/marketplace/datasets/ds1/download/redeem", {
        method: "POST",
        body: JSON.stringify({ token: "not.a.valid.token" }),
        headers: { "content-type": "application/json" },
      }),
      "ds1",
    );
    assert.equal(res.status, 403);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.ok, false);
    assert.equal(/\/tmp\/|postgresql:\/\//i.test(JSON.stringify(body)), false);
  });

  it("safeErrorMessage strips filesystem paths and database URLs", () => {
    const msg = safeErrorMessageForTests(
      new Error("failed at /tmp/noro/secret.bin via postgresql://user:pass@host/db"),
    );
    assert.equal(/\/tmp\//.test(msg), false);
    assert.equal(/postgresql:\/\//i.test(msg), false);
    assert.match(msg, /\[path\]/);
    assert.match(msg, /\[database\]/);
  });

  it("rate limiter trips after import budget", () => {
    const key = "import:acc_rate";
    let blocked = false;
    for (let i = 0; i < MARKETPLACE_IMPORT_RATE_LIMIT + 3; i++) {
      const r = checkMarketplaceRateLimit({
        key,
        limit: MARKETPLACE_IMPORT_RATE_LIMIT,
        windowMs: 60_000,
      });
      if (!r.ok) {
        blocked = true;
        break;
      }
    }
    assert.equal(blocked, true);
  });

  it("listDatasetsByOwner isolates two sellers", async () => {
    const repo = getMemoryMarketplaceRepository();
    await repo.createDataset({
      id: "ds_a",
      ownerAccountId: "a1",
      title: "A only",
      description: "x",
      status: "DRAFT",
      qualityStatus: "PENDING",
      legalStatus: "PENDING",
      proposedPriceCents: 100,
      currency: "USD",
      commissionBps: 1500,
      coverageSummary: "",
      limitations: "",
      attributionNotice: "",
      independentlyVerifiedFields: false,
      schemaJson: "[]",
      rowCount: null,
      rights: null,
      qualityWarnAccepted: false,
      qualityWarnAcceptedAt: null,
      qualityWarnAcceptedBy: null,
      qualityWarnAcceptedReason: null,
      statusReason: "",
    });
    const owned = await repo.listDatasetsByOwner("a1");
    const other = await repo.listDatasetsByOwner("a2");
    assert.equal(owned.some((d) => d.id === "ds_a"), true);
    assert.equal(other.length, 0);
  });
});
