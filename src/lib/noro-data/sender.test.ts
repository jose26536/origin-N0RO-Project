import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectSenderConfig,
  SENDER_CONFIGURATION_REQUIRED,
  sendWithConfiguredProvider,
  verifySender,
} from "./sender";

describe("sender abstraction", () => {
  it("returns SENDER_CONFIGURATION_REQUIRED when no provider secrets exist", async () => {
    const env = {};
    const config = detectSenderConfig(env);
    assert.equal(config.configured, false);
    assert.equal(config.code, SENDER_CONFIGURATION_REQUIRED);
    const verified = await verifySender(env);
    assert.equal(verified.ok, false);
    assert.equal(verified.code, SENDER_CONFIGURATION_REQUIRED);
    const sent = await sendWithConfiguredProvider(
      { to: "a@example.com", subject: "Hi", body: "Hello" },
      env,
    );
    assert.equal(sent.ok, false);
    if (!sent.ok) assert.equal(sent.code, SENDER_CONFIGURATION_REQUIRED);
  });

  it("detects Resend without exposing the key", () => {
    const config = detectSenderConfig({
      RESEND_API_KEY: "re_test_key_present_12",
      RESEND_FROM: "NORO <data@n0ro.com>",
    });
    assert.equal(config.configured, true);
    assert.equal(config.provider, "resend");
    assert.equal(JSON.stringify(config).includes("re_test_key_present_12"), false);
  });
});
