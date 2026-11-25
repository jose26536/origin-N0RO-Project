import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { verifyTestCheckout } from "./verify-test-checkout";

const TEST_KEY = "sk_test_example_not_a_real_key";
const LIVE_KEY = "sk_live_example_not_a_real_key";

describe("Verify test checkout", () => {
  it("starts a trial with the 4242 test card and creates no live charge", () => {
    const result = verifyTestCheckout({ secretKey: TEST_KEY, cardNumber: "4242 4242 4242 4242" });
    assert.equal(result.ok, true);
    if (!result.ok) throw new Error("expected trial");
    assert.equal(result.mode, "test");
    assert.equal(result.trialStarted, true);
    assert.equal(result.liveCharge, false);
    assert.equal(result.card, "4242");
  });

  it("refuses a live key even when the test card is used", () => {
    const result = verifyTestCheckout({ secretKey: LIVE_KEY, cardNumber: "4242424242424242" });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error("expected refusal");
    assert.equal(result.code, "live_key_refused");
    assert.equal(result.liveCharge, false);
  });

  it("does not accept another card in test mode", () => {
    const result = verifyTestCheckout({ secretKey: TEST_KEY, cardNumber: "4000000000000002" });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error("expected refusal");
    assert.equal(result.code, "test_card_required");
    assert.equal(result.liveCharge, false);
  });
});
