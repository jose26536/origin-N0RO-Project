import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkoutAvailable, isTestBilling } from "./billing-mode";

describe("billing buttons by Stripe mode", () => {
  it("offers checkout in live and test mode when configured", () => {
    assert.equal(checkoutAvailable({ mode: "live", configured: true }), true);
    assert.equal(checkoutAvailable({ mode: "test", configured: true }), true);
  });

  it("never offers checkout when billing is unset, blocked or unknown", () => {
    assert.equal(checkoutAvailable({ mode: "unset", configured: false }), false);
    assert.equal(checkoutAvailable({ mode: "live", configured: false }), false);
    assert.equal(checkoutAvailable({ mode: "test", configured: false }), false);
    assert.equal(checkoutAvailable({ mode: "other", configured: true }), false);
    assert.equal(checkoutAvailable(null), false);
    assert.equal(checkoutAvailable(undefined), false);
  });

  it("labels test mode only when test billing is configured", () => {
    assert.equal(isTestBilling({ mode: "test", configured: true }), true);
    assert.equal(isTestBilling({ mode: "live", configured: true }), false);
    assert.equal(isTestBilling({ mode: "test", configured: false }), false);
  });
});
