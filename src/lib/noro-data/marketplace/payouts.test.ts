import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { attemptSellerPayout, marketplacePayoutsEnabled } from "./payouts";

const ORIGINAL = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL);
});

describe("marketplacePayoutsEnabled", () => {
  it("defaults off", () => {
    delete process.env.NORO_MARKETPLACE_PAYOUTS_ENABLED;
    assert.equal(marketplacePayoutsEnabled(process.env), false);
  });

  it("stays off without stripe_test + sk_test even if flag set", () => {
    process.env.NORO_MARKETPLACE_PAYOUTS_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_x";
    assert.equal(marketplacePayoutsEnabled(process.env), false);
  });

  it("requires stripe_test + test key + explicit flag", () => {
    process.env.NORO_MARKETPLACE_PAYOUTS_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_x";
    assert.equal(marketplacePayoutsEnabled(process.env), true);
  });
});

describe("attemptSellerPayout", () => {
  it("fails closed with payouts_disabled by default", async () => {
    delete process.env.NORO_MARKETPLACE_PAYOUTS_ENABLED;
    const result = await attemptSellerPayout("seller_x", 1000);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "payouts_disabled");
  });
});
