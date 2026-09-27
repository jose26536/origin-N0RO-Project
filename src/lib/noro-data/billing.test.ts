import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { billingStatus, stripeMode } from "./billing";
import { createMemoryStore } from "./store";

describe("NORO Data billing", () => {
  it("refuses to pretend Stripe is live when unconfigured", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    assert.equal(stripeMode(), "unset");
    assert.equal(billingStatus().configured, false);
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
  });

  it("keeps live checkout disabled until operator flag (no self-charge path)", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    const prevFlag = process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    process.env.STRIPE_SECRET_KEY = "sk_live_dummy_not_a_real_secret";
    delete process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    assert.equal(stripeMode(), "live");
    assert.equal(billingStatus().blocked, "live_checkout_disabled");
    assert.equal(billingStatus().configured, false);
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
    if (prevFlag === undefined) delete process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    else process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED = prevFlag;
  });

  it("grants prepaid credits once per Stripe event id", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("pay@example.com");
    const first = await store.grantPayment({
      accountId: account.id,
      packId: "pack_10k",
      credits: 10_000,
      amountCents: 900,
      stripeEventId: "pi_test_duplicate",
      mode: "test",
    });
    const second = await store.grantPayment({
      accountId: account.id,
      packId: "pack_10k",
      credits: 10_000,
      amountCents: 900,
      stripeEventId: "pi_test_duplicate",
      mode: "test",
    });
    assert.equal(first.granted, true);
    assert.equal(first.duplicate, false);
    assert.equal(second.granted, false);
    assert.equal(second.duplicate, true);
    const after = await store.getAccount(account.id);
    assert.equal(after?.creditBalance, 10_500);
    assert.equal(after?.paidCentsLifetime, 900);
  });

  it("fails closed on the operator API and page without an operator key", () => {
    const route = readFileSync("src/app/api/noro-data/operator/route.ts", "utf8");
    const page = readFileSync("src/app/internal/data/page.tsx", "utf8");
    const dataWebhook = readFileSync("src/app/api/noro-data/billing/webhook/route.ts", "utf8");
    const paymentsWebhook = readFileSync("src/app/api/payments/stripe-webhook/route.ts", "utf8");
    assert.match(route, /requireInternalOperator/);
    assert.match(page, /requireInternalOperator/);
    assert.match(page, /DENIED/);
    assert.match(dataWebhook, /handleStripeWebhook/);
    assert.match(paymentsWebhook, /handleStripeWebhook/);
  });

  it("verifies webhook signatures, grants once, and refuses live events", async () => {
    const prevKey = process.env.STRIPE_SECRET_KEY;
    const prevWh = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_SECRET_KEY = "sk_test_noro_dummy";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_noro_test_secret";
    try {
      const { handleStripeWebhook } = await import("./billing");
      const { getStore, resetStore } = await import("./store");
      const Stripe = (await import("stripe")).default;
      resetStore();
      const store = getStore();
      const account = await store.createAccount("webhook@example.com");
      const payload = JSON.stringify({
        id: "evt_noro_test_1",
        object: "event",
        type: "checkout.session.completed",
        livemode: false,
        data: {
          object: {
            id: "cs_test_noro_1",
            object: "checkout.session",
            livemode: false,
            payment_status: "paid",
            payment_intent: "pi_noro_test_1",
            amount_total: 900,
            metadata: {
              noro_account_id: account.id,
              noro_pack_id: "pack_10k",
              noro_credits: "10000",
            },
          },
        },
      });
      const header = Stripe.webhooks.generateTestHeaderString({
        payload,
        secret: "whsec_noro_test_secret",
      });
      const first = await handleStripeWebhook(payload, header);
      assert.equal(first.ok, true);
      assert.equal("granted" in first && first.granted, true);
      const replay = await handleStripeWebhook(payload, header);
      assert.equal(replay.ok, true);
      assert.equal("duplicate" in replay && replay.duplicate, true);
      const after = await store.getAccount(account.id);
      assert.equal(after?.creditBalance, 10_500);

      await assert.rejects(() => handleStripeWebhook(payload, "t=1,v1=deadbeef"));

      const livePayload = JSON.stringify({
        id: "evt_noro_live",
        object: "event",
        type: "checkout.session.completed",
        livemode: true,
        data: {
          object: {
            id: "cs_live",
            livemode: true,
            payment_status: "paid",
            metadata: {
              noro_account_id: account.id,
              noro_pack_id: "pack_10k",
            },
          },
        },
      });
      const liveHeader = Stripe.webhooks.generateTestHeaderString({
        payload: livePayload,
        secret: "whsec_noro_test_secret",
      });
      const live = await handleStripeWebhook(livePayload, liveHeader);
      assert.equal(live.ok, false);
      if (!live.ok) assert.equal(live.code, "live_key_refused");
      const still = await store.getAccount(account.id);
      assert.equal(still?.creditBalance, 10_500);
    } finally {
      if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = prevKey;
      if (prevWh === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevWh;
    }
  });
});
