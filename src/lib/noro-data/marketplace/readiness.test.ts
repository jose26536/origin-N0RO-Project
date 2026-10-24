import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertMarketplaceDurableConfig,
  isMarketplaceMemoryAllowed,
  isMarketplaceProductionRuntime,
  shouldUsePrismaMarketplace,
} from "./repository";
import { assertMarketplaceStorageConfigured } from "./storage";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { sellerMayOperate, sellerUploadsOpen } from "./policy";
import { getMarketplaceHealth } from "./health";

describe("marketplace production readiness selection", () => {
  it("uses Prisma by default when DATABASE_URL is set outside tests", () => {
    assert.equal(
      shouldUsePrismaMarketplace({
        DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db",
        NODE_ENV: "production",
        FLY_APP_NAME: "n0ro",
      }),
      true,
    );
  });

  it("does not silently allow memory in production", () => {
    assert.equal(isMarketplaceProductionRuntime({ NODE_ENV: "production" }), true);
    assert.equal(isMarketplaceProductionRuntime({ FLY_APP_NAME: "n0ro" }), true);
    assert.equal(isMarketplaceMemoryAllowed({ NODE_ENV: "production" }), false);
    assert.equal(
      isMarketplaceMemoryAllowed({ NODE_ENV: "production", NORO_MARKETPLACE_ALLOW_MEMORY: "1" }),
      true,
    );

    assert.throws(
      () =>
        assertMarketplaceDurableConfig({
          NODE_ENV: "production",
          FLY_APP_NAME: "n0ro",
          // no DATABASE_URL → would otherwise fall back to memory
        }),
      (e: Error & { code?: string }) => e.code === "marketplace_requires_durable_store",
    );

    assert.throws(
      () =>
        assertMarketplaceDurableConfig({
          NODE_ENV: "production",
          NORO_MARKETPLACE_STORE: "memory",
        }),
      (e: Error & { code?: string }) =>
        e.code === "marketplace_memory_forbidden" || e.code === "marketplace_requires_durable_store",
    );

    assert.throws(
      () =>
        assertMarketplaceDurableConfig({
          NODE_ENV: "production",
          NORO_MARKETPLACE_STORE: "prisma",
          // prisma forced but DATABASE_URL missing
        }),
      (e: Error & { code?: string }) => e.code === "marketplace_database_unconfigured",
    );
  });

  it("allows memory for unit tests without DATABASE_URL", () => {
    assert.equal(
      shouldUsePrismaMarketplace({
        NODE_TEST_CONTEXT: "1",
        NODE_ENV: "test",
      }),
      false,
    );
    assert.doesNotThrow(() =>
      assertMarketplaceDurableConfig({
        NODE_TEST_CONTEXT: "1",
        NODE_ENV: "test",
      }),
    );
  });

  it("requires NORO_DATA_ROOT in production for file storage", () => {
    assert.throws(
      () => assertMarketplaceStorageConfigured({ NODE_ENV: "production" }),
      (e: Error & { code?: string }) => e.code === "marketplace_storage_unconfigured",
    );
    assert.doesNotThrow(() =>
      assertMarketplaceStorageConfigured({ NODE_ENV: "production", NORO_DATA_ROOT: "/data" }),
    );
    assert.doesNotThrow(() => assertMarketplaceStorageConfigured({ NODE_ENV: "test" }));
  });

  it("never embeds connection strings in durable-config errors", () => {
    try {
      assertMarketplaceDurableConfig({
        NODE_ENV: "production",
        NORO_MARKETPLACE_STORE: "prisma",
        DATABASE_URL: "",
      });
      assert.fail("expected throw");
    } catch (e) {
      const msg = (e as Error).message;
      assert.equal(/postgresql:\/\//i.test(msg), false);
      assert.equal(/password/i.test(msg), false);
    }
  });

  it("defaults purchases off and refuses marketplace live mode", () => {
    assert.equal(marketplacePurchasesEnabled({}), false);
    assert.equal(marketplacePurchaseMode({}), "disabled");
    assert.equal(
      marketplacePurchaseMode({
        NORO_MARKETPLACE_PURCHASES_ENABLED: "1",
        NORO_MARKETPLACE_PURCHASE_MODE: "live",
      }),
      "disabled",
    );
    assert.equal(
      marketplacePurchaseMode({
        NORO_MARKETPLACE_PURCHASES_ENABLED: "1",
        NORO_MARKETPLACE_PURCHASE_MODE: "stripe_test",
      }),
      "stripe_test",
    );
  });

  it("denies unverified sellers and keeps production uploads closed by default", () => {
    assert.equal(sellerUploadsOpen({}), false);
    const denied = sellerMayOperate({
      id: "p1",
      accountId: "acc1",
      role: "seller",
      displayName: "S",
      organization: "O",
      country: "US",
      businessContact: "s@example.com",
      website: null,
      businessType: "data",
      verificationStatus: "UNVERIFIED",
      createdAt: "",
      updatedAt: "",
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.code, "seller_not_approved");

    const verifiedClosed = sellerMayOperate(
      {
        id: "p1",
        accountId: "acc1",
        role: "seller",
        displayName: "S",
        organization: "O",
        country: "US",
        businessContact: "s@example.com",
        website: null,
        businessType: "data",
        verificationStatus: "VERIFIED",
        createdAt: "",
        updatedAt: "",
      },
      { NODE_ENV: "production", FLY_APP_NAME: "n0ro" },
    );
    assert.equal(verifiedClosed.ok, false);
    if (!verifiedClosed.ok) assert.equal(verifiedClosed.code, "seller_uploads_closed");

    const allowlisted = sellerMayOperate(
      {
        id: "p1",
        accountId: "acc_invited",
        role: "seller",
        displayName: "S",
        organization: "O",
        country: "US",
        businessContact: "s@example.com",
        website: null,
        businessType: "data",
        verificationStatus: "UNVERIFIED",
        createdAt: "",
        updatedAt: "",
      },
      {
        NODE_ENV: "production",
        FLY_APP_NAME: "n0ro",
        NORO_MARKETPLACE_SELLER_ALLOWLIST: "acc_invited",
      },
    );
    assert.equal(allowlisted.ok, true);
  });

  it("reports marketplace health without secrets", () => {
    const health = getMarketplaceHealth({
      NODE_ENV: "test",
      NORO_DATA_ROOT: "/tmp/noro-health",
      NORO_MARKETPLACE_PURCHASES_ENABLED: "0",
    });
    assert.equal(health.purchasesEnabled, false);
    assert.equal(health.purchaseMode, "disabled");
    assert.equal(health.sellerUploadsOpen, false);
    assert.equal(JSON.stringify(health).includes("postgresql://"), false);
    assert.equal(JSON.stringify(health).includes("sk_"), false);
  });
});
