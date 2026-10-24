import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { getMarketplaceConfigReport } from "./config";

const ORIGINAL = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL);
});

describe("getMarketplaceConfigReport", () => {
  it("lists missing Stripe test credentials with exact setup instructions", () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    delete process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_WEBHOOK_SECRET_TEST;
    process.env.STRIPE_SECRET_KEY = "sk_live_platform";
    const report = getMarketplaceConfigReport(process.env);
    assert.equal(report.readyForStripeTestCheckout, false);
    assert.equal(report.payoutsEnabled, false);
    assert.ok(report.missingExternalActions.some((a) => a.includes("NORO_MARKETPLACE_STRIPE_SECRET_KEY")));
    assert.ok(report.missingExternalActions.some((a) => a.includes("NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET")));
    const keyItem = report.items.find((i) => i.id === "marketplace_stripe_test_key");
    assert.equal(keyItem?.ok, false);
    assert.match(keyItem?.instruction || "", /Test Secret key|test-secret-key/i);
  });

  it("marks checkout ready only when stripe_test + key + webhook present", () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_ready";
    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = "whsec_ready";
    delete process.env.STRIPE_LIVE_WEBHOOK_SECRET;
    const report = getMarketplaceConfigReport(process.env);
    assert.equal(report.readyForStripeTestCheckout, true);
    assert.equal(report.readyForConnectOnboarding, true);
    assert.equal(report.readyForTestPayout, false);
  });

  it("refuses live webhook secret reuse", () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_ready";
    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = "whsec_same";
    process.env.STRIPE_LIVE_WEBHOOK_SECRET = "whsec_same";
    const report = getMarketplaceConfigReport(process.env);
    assert.equal(report.readyForStripeTestCheckout, false);
    const item = report.items.find((i) => i.id === "webhook_not_live_secret");
    assert.equal(item?.ok, false);
  });
});
