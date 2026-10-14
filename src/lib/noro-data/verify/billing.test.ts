import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billingStatus, createVerifyCheckout, stripeMode } from "../billing";
import { LIVE_VERIFY_PRICE_ID, TEST_VERIFY_PRICE_ID_DEFAULT, verifyPriceIdForMode } from "./catalog";

describe("NORO Verify Stripe catalog", () => {
  it("keeps TEST and LIVE price IDs distinct", () => {
    assert.notEqual(TEST_VERIFY_PRICE_ID_DEFAULT, LIVE_VERIFY_PRICE_ID);
    assert.equal(verifyPriceIdForMode("test"), TEST_VERIFY_PRICE_ID_DEFAULT);
    assert.equal(verifyPriceIdForMode("live"), LIVE_VERIFY_PRICE_ID);
  });

  it("refuses to place LIVE price under TEST mode in createVerifyCheckout", async () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    const prevPrice = process.env.STRIPE_VERIFY_PRICE_ID_TEST;
    process.env.STRIPE_SECRET_KEY = "sk_test_noro_dummy";
    process.env.STRIPE_VERIFY_PRICE_ID_TEST = LIVE_VERIFY_PRICE_ID;
    const result = await createVerifyCheckout({ accountId: "acct_x", origin: "https://n0ro.com" });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "live_price_in_test");
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
    if (prevPrice === undefined) delete process.env.STRIPE_VERIFY_PRICE_ID_TEST;
    else process.env.STRIPE_VERIFY_PRICE_ID_TEST = prevPrice;
  });
});

describe("NORO Verify entitlement", () => {
  it("reports test billing configured with verify price", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_test_noro_dummy";
    assert.equal(stripeMode(), "test");
    assert.equal(billingStatus().configured, true);
    assert.equal(billingStatus().verifyPriceId, TEST_VERIFY_PRICE_ID_DEFAULT);
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
  });
});
