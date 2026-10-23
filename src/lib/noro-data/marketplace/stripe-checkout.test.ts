import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  createMarketplaceCheckoutSession,
  marketplaceStripeCheckoutReady,
  marketplaceStripeSecretKey,
} from "./stripe-checkout";

const ORIGINAL = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL);
});

describe("marketplaceStripeSecretKey", () => {
  it("refuses platform live keys for marketplace", () => {
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_should_never_be_used_for_marketplace";
    const status = marketplaceStripeSecretKey(process.env);
    assert.equal(status.configured, false);
    assert.equal(status.reason, "platform_live_key_refused_for_marketplace");
  });

  it("refuses dedicated live marketplace keys", () => {
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_live_marketplace_refused";
    const status = marketplaceStripeSecretKey(process.env);
    assert.equal(status.configured, false);
    assert.equal(status.reason, "marketplace_live_key_refused");
  });

  it("accepts dedicated marketplace test keys", () => {
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_marketplace_unit";
    delete process.env.STRIPE_SECRET_KEY;
    const status = marketplaceStripeSecretKey(process.env);
    assert.equal(status.configured, true);
    if (status.configured) {
      assert.equal(status.source, "marketplace");
      assert.equal(status.mode, "test");
    }
  });

  it("accepts platform test keys when marketplace key unset", () => {
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_test_platform_unit";
    const status = marketplaceStripeSecretKey(process.env);
    assert.equal(status.configured, true);
    if (status.configured) assert.equal(status.source, "platform_test");
  });
});

describe("createMarketplaceCheckoutSession", () => {
  it("creates a test Checkout Session via injected client", async () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_unit";
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.n0ro.com";

    const created: unknown[] = [];
    const client = {
      checkout: {
        sessions: {
          create: async (params: unknown) => {
            created.push(params);
            return {
              id: "cs_test_unit_1",
              url: "https://checkout.stripe.com/c/pay/cs_test_unit_1",
              livemode: false,
            };
          },
        },
      },
    };

    const result = await createMarketplaceCheckoutSession(
      {
        purchaseId: "mpur_1",
        buyerAccountId: "buyer_1",
        datasetId: "mds_1",
        datasetTitle: "Unit Dataset",
        amountCents: 2500,
        externalRef: "mchk_unit",
      },
      process.env,
      client as never,
    );

    assert.equal(result.sessionId, "cs_test_unit_1");
    assert.equal(result.livemode, false);
    assert.match(result.checkoutUrl, /^https:\/\/checkout\.stripe\.com\//);
    const params = created[0] as {
      metadata: Record<string, string>;
      client_reference_id: string;
      line_items: Array<{ price_data: { unit_amount: number } }>;
    };
    assert.equal(params.client_reference_id, "mpur_1");
    assert.equal(params.metadata.marketplace_purchase_id, "mpur_1");
    assert.equal(params.metadata.noro_buyer_account_id, "buyer_1");
    assert.equal(params.line_items[0].price_data.unit_amount, 2500);
  });

  it("refuses session creation outside stripe_test mode", async () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_unit";
    await assert.rejects(
      () =>
        createMarketplaceCheckoutSession({
          purchaseId: "mpur_1",
          buyerAccountId: "buyer_1",
          datasetId: "mds_1",
          datasetTitle: "Unit Dataset",
          amountCents: 2500,
          externalRef: "mchk_unit",
        }),
      (e: { code?: string }) => e.code === "stripe_test_required",
    );
  });

  it("reports checkout readiness only when mode + test key are present", () => {
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.STRIPE_SECRET_KEY = "sk_live_blocked";
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    assert.equal(marketplaceStripeCheckoutReady(process.env), false);

    process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY = "sk_test_ready";
    assert.equal(marketplaceStripeCheckoutReady(process.env), true);
  });
});
