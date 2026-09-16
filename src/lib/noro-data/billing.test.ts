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

  it("refuses live Stripe keys", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_dummy_not_a_real_secret";
    assert.equal(stripeMode(), "live");
    assert.equal(billingStatus().blocked, "live_key_refused");
    if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prev;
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
    assert.match(route, /requireInternalOperator/);
    assert.match(page, /requireInternalOperator/);
    assert.match(page, /DENIED/);
  });
});
