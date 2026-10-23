/**
 * Marketplace Stripe Checkout (TEST MODE ONLY).
 *
 * Never uses platform live keys. Requires a dedicated sk_test_ secret
 * (NORO_MARKETPLACE_STRIPE_SECRET_KEY preferred, or STRIPE_SECRET_KEY when it is already test).
 * Live charges and Connect payouts stay off until explicit operator approval.
 */

import { publicSiteOrigin } from "@/lib/noro-data/billing";
import type Stripe from "stripe";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";

export type MarketplaceStripeKeyStatus =
  | { configured: true; source: "marketplace" | "platform_test"; mode: "test"; key: string }
  | { configured: false; reason: string; key?: undefined };

/** Resolve a marketplace-safe Stripe secret. Live keys are always refused. */
export function marketplaceStripeSecretKey(
  env: NodeJS.ProcessEnv = process.env,
): MarketplaceStripeKeyStatus {
  const dedicated = env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim() || "";
  if (dedicated) {
    if (dedicated.startsWith("sk_live_") || dedicated.startsWith("rk_live_")) {
      return { configured: false, reason: "marketplace_live_key_refused" };
    }
    if (dedicated.startsWith("sk_test_") || dedicated.startsWith("rk_test_")) {
      return { configured: true, source: "marketplace", mode: "test", key: dedicated };
    }
    return { configured: false, reason: "marketplace_key_unrecognized" };
  }

  const platform = env.STRIPE_SECRET_KEY?.trim() || "";
  if (!platform) return { configured: false, reason: "stripe_unconfigured" };
  if (platform.startsWith("sk_live_") || platform.startsWith("rk_live_")) {
    return {
      configured: false,
      reason: "platform_live_key_refused_for_marketplace",
    };
  }
  if (platform.startsWith("sk_test_") || platform.startsWith("rk_test_")) {
    return { configured: true, source: "platform_test", mode: "test", key: platform };
  }
  return { configured: false, reason: "stripe_key_unrecognized" };
}

export function marketplaceStripeCheckoutReady(env: NodeJS.ProcessEnv = process.env): boolean {
  return marketplacePurchasesEnabled(env) &&
    marketplacePurchaseMode(env) === "stripe_test" &&
    marketplaceStripeSecretKey(env).configured;
}

async function marketplaceStripeClient(env: NodeJS.ProcessEnv = process.env): Promise<Stripe> {
  const status = marketplaceStripeSecretKey(env);
  if (!status.configured) {
    throw Object.assign(new Error(status.reason), { code: status.reason });
  }
  const Stripe = (await import("stripe")).default;
  return new Stripe(status.key);
}

export type MarketplaceCheckoutSessionInput = {
  purchaseId: string;
  buyerAccountId: string;
  datasetId: string;
  datasetTitle: string;
  amountCents: number;
  externalRef: string;
  currency?: string;
  successPath?: string;
  cancelPath?: string;
};

export type MarketplaceCheckoutSessionResult = {
  sessionId: string;
  checkoutUrl: string;
  mode: "stripe_test";
  livemode: false;
};

/**
 * Create a Stripe Checkout Session for a PENDING marketplace purchase.
 * Hard-fails if the resolved key is live or mode is not stripe_test.
 */
export async function createMarketplaceCheckoutSession(
  input: MarketplaceCheckoutSessionInput,
  env: NodeJS.ProcessEnv = process.env,
  client?: Pick<Stripe, "checkout">,
): Promise<MarketplaceCheckoutSessionResult> {
  if (!marketplacePurchasesEnabled(env)) {
    throw Object.assign(new Error("purchase_disabled"), { code: "purchase_disabled" });
  }
  if (marketplacePurchaseMode(env) !== "stripe_test") {
    throw Object.assign(new Error("stripe_test_required"), {
      code: "stripe_test_required",
      message: "Marketplace Checkout Sessions are only created in stripe_test mode.",
    });
  }
  if (!Number.isFinite(input.amountCents) || input.amountCents < 50) {
    throw Object.assign(new Error("invalid_amount"), {
      code: "invalid_amount",
      message: "amountCents must be at least 50 (Stripe minimum).",
    });
  }

  const stripe = client ?? (await marketplaceStripeClient(env));
  const origin = publicSiteOrigin(env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_APP_URL);
  const successPath = input.successPath || "/data/marketplace?checkout=success";
  const cancelPath = input.cancelPath || "/data/marketplace?checkout=cancelled";

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: input.purchaseId,
    success_url: `${origin}${successPath}&purchaseId=${encodeURIComponent(input.purchaseId)}`,
    cancel_url: `${origin}${cancelPath}&purchaseId=${encodeURIComponent(input.purchaseId)}`,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: (input.currency || "usd").toLowerCase(),
          unit_amount: Math.floor(input.amountCents),
          product_data: {
            name: `N0RO Dataset — ${input.datasetTitle}`.slice(0, 120),
            metadata: {
              dataset_id: input.datasetId,
              marketplace_purchase_id: input.purchaseId,
            },
          },
        },
      },
    ],
    metadata: {
      marketplace_purchase_id: input.purchaseId,
      noro_marketplace_purchase_id: input.purchaseId,
      noro_buyer_account_id: input.buyerAccountId,
      buyer_account_id: input.buyerAccountId,
      marketplace_external_ref: input.externalRef,
      noro_checkout_ref: input.externalRef,
      dataset_id: input.datasetId,
      amount_cents: String(Math.floor(input.amountCents)),
      noro_product: "marketplace_dataset",
    },
    payment_intent_data: {
      metadata: {
        marketplace_purchase_id: input.purchaseId,
        noro_buyer_account_id: input.buyerAccountId,
        marketplace_external_ref: input.externalRef,
        dataset_id: input.datasetId,
      },
    },
  });

  if (session.livemode === true) {
    throw Object.assign(new Error("live_checkout_refused"), {
      code: "live_checkout_refused",
      message: "Marketplace refused a live Checkout Session.",
    });
  }
  if (!session.url) {
    throw Object.assign(new Error("checkout_url_missing"), { code: "checkout_url_missing" });
  }

  return {
    sessionId: session.id,
    checkoutUrl: session.url,
    mode: "stripe_test",
    livemode: false,
  };
}
