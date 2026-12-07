import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contractMode } from "./billing-repository";

describe("billing contracts are read in the running Stripe mode", () => {
  it("reads test contracts when production runs on Stripe test keys", () => {
    assert.equal(contractMode({ STRIPE_SECRET_KEY: "sk_test_abc" }), "test");
    assert.equal(contractMode({ STRIPE_SECRET_KEY: "  rk_test_abc  " }), "test");
  });

  it("reads only live contracts on live keys", () => {
    assert.equal(contractMode({ STRIPE_SECRET_KEY: "sk_live_abc" }), "live");
    assert.equal(contractMode({ STRIPE_SECRET_KEY: "rk_live_abc" }), "live");
  });

  it("keeps the previous live default when no key is set", () => {
    assert.equal(contractMode({}), "live");
  });

  it("uses test contracts inside the test runner", () => {
    assert.equal(contractMode({ NODE_TEST_CONTEXT: "child", STRIPE_SECRET_KEY: "sk_live_abc" }), "test");
  });
});
