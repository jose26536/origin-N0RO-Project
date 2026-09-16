import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billingStatus, stripeMode } from "./billing";

describe("NORO Data billing", () => {
  it("refuses to pretend Stripe is live when unconfigured", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    assert.equal(stripeMode(), "unset");
    assert.equal(billingStatus().configured, false);
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
  });

  it("refuses live Stripe keys", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_dummy_not_a_real_secret";
    assert.equal(stripeMode(), "live");
    assert.equal(billingStatus().blocked, "live_key_refused");
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
  });
});
