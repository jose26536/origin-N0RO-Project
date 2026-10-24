/**
 * Marketplace Stripe webhook adapter (test mode only).
 * Live events are always rejected. Signature must verify before any fulfillment.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { fulfillMarketplacePurchase, type MarketplaceDeps } from "./service";

export type MarketplaceWebhookResult =
  | { ok: true; handled: boolean; purchaseId?: string; outcome?: string; duplicate?: boolean }
  | { ok: false; code: string; message: string };

/**
 * Prefer marketplace-specific secret; fall back to platform **test** webhook secret.
 * Never returns the live webhook secret (fail closed).
 */
export function marketplaceWebhookSecret(env: NodeJS.ProcessEnv = process.env): string | null {
  const live = env.STRIPE_LIVE_WEBHOOK_SECRET?.trim() || env.STRIPE_WEBHOOK_SECRET_LIVE?.trim() || "";
  const dedicated = env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET?.trim();
  if (dedicated) {
    if (live && dedicated === live) return null;
    return dedicated;
  }
  const test = env.STRIPE_WEBHOOK_SECRET_TEST?.trim() || env.STRIPE_TEST_WEBHOOK_SECRET?.trim();
  if (!test) return null;
  if (live && test === live) return null;
  return test;
}

/**
 * Verify Stripe-style signature header without requiring the Stripe SDK.
 * Format: t=<unix>,v1=<hex hmac of `${t}.${rawBody}`>
 */
export function verifyMarketplaceStripeSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  opts?: { toleranceSec?: number; nowSec?: number },
): { ok: true; timestamp: number } | { ok: false; code: string } {
  if (!signatureHeader?.trim()) return { ok: false, code: "invalid_signature" };
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((p) => {
      const [k, ...rest] = p.trim().split("=");
      return [k, rest.join("=")];
    }),
  ) as Record<string, string>;
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(t) || !v1) return { ok: false, code: "invalid_signature" };

  const tolerance = opts?.toleranceSec ?? 300;
  const now = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - t) > tolerance) return { ok: false, code: "timestamp_outside_tolerance" };

  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, code: "invalid_signature" };
  }
  return { ok: true, timestamp: t };
}

/** Build a valid test signature for unit tests (never use in production callers). */
export function signMarketplaceWebhookForTests(
  rawBody: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): string {
  const v1 = createHmac("sha256", secret).update(`${timestampSec}.${rawBody}`).digest("hex");
  return `t=${timestampSec},v1=${v1}`;
}

type StripeLikeEvent = {
  id: string;
  type: string;
  livemode?: boolean;
  data?: {
    object?: {
      id?: string;
      amount_total?: number | null;
      amount?: number | null;
      payment_status?: string;
      status?: string;
      metadata?: Record<string, string | undefined>;
      client_reference_id?: string | null;
    };
  };
};

function parseEvent(rawBody: string): StripeLikeEvent | null {
  try {
    const parsed = JSON.parse(rawBody) as StripeLikeEvent;
    if (!parsed?.id || !parsed?.type) return null;
    return parsed;
  } catch {
    return null;
  }
}

function mapOutcome(type: string, obj: NonNullable<StripeLikeEvent["data"]>["object"]): "completed" | "cancelled" | "refunded" | null {
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    if (obj?.payment_status && obj.payment_status !== "paid" && obj.payment_status !== "no_payment_required") {
      return null;
    }
    return "completed";
  }
  if (
    type === "checkout.session.expired" ||
    type === "checkout.session.async_payment_failed" ||
    type === "payment_intent.payment_failed"
  ) {
    return "cancelled";
  }
  if (
    type === "charge.refunded" ||
    type === "charge.refund.updated" ||
    type === "refund.created" ||
    type === "charge.dispute.created" ||
    type === "charge.dispute.funds_withdrawn"
  ) {
    return "refunded";
  }
  return null;
}

/**
 * Handle a marketplace Stripe webhook. Always rejects livemode.
 * Requires purchases enabled in stripe_test (or ledger for refunds on existing intents).
 */
export async function handleMarketplaceStripeWebhook(
  rawBody: string,
  signatureHeader: string | null,
  deps?: MarketplaceDeps,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MarketplaceWebhookResult> {
  if (!marketplacePurchasesEnabled(env)) {
    return { ok: false, code: "purchase_disabled", message: "Marketplace purchases are disabled." };
  }
  const mode = marketplacePurchaseMode(env);
  if (mode === "disabled") {
    return { ok: false, code: "purchase_disabled", message: "Marketplace purchase mode disabled." };
  }
  // Live Stripe mode is never accepted for marketplace.
  if (mode !== "stripe_test" && mode !== "ledger") {
    return { ok: false, code: "purchase_disabled", message: "Unsupported marketplace purchase mode." };
  }

  const secret = marketplaceWebhookSecret(env);
  if (!secret) {
    return {
      ok: false,
      code: "webhook_unconfigured",
      message:
        "Marketplace webhook secret not configured (or equals live webhook secret — refused).",
    };
  }

  // Refuse using platform live Stripe key context for marketplace webhooks.
  const liveKey =
    env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim().startsWith("sk_live_") ||
    env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim().startsWith("rk_live_");
  if (liveKey) {
    return {
      ok: false,
      code: "marketplace_live_key_refused",
      message: "Marketplace webhook refused because a live marketplace Stripe key is configured.",
    };
  }

  const verified = verifyMarketplaceStripeSignature(rawBody, signatureHeader, secret);
  if (!verified.ok) {
    return { ok: false, code: verified.code, message: "Webhook signature verification failed." };
  }

  const event = parseEvent(rawBody);
  if (!event) return { ok: false, code: "invalid_payload", message: "Invalid webhook JSON." };
  if (event.livemode === true) {
    return { ok: false, code: "live_events_rejected", message: "Marketplace rejects live Stripe events." };
  }

  const obj = event.data?.object;
  const outcome = mapOutcome(event.type, obj);
  if (!outcome) {
    return { ok: true, handled: false };
  }

  // Payment completion/cancel require stripe_test. Refunds/disputes may apply to ledger entitlements.
  if ((outcome === "completed" || outcome === "cancelled") && mode !== "stripe_test") {
    return {
      ok: false,
      code: "stripe_test_required",
      message: "Checkout completion webhooks require NORO_MARKETPLACE_PURCHASE_MODE=stripe_test.",
    };
  }

  const meta = obj?.metadata || {};
  let purchaseId =
    meta.marketplace_purchase_id ||
    meta.noro_marketplace_purchase_id ||
    obj?.client_reference_id ||
    "";
  const buyerAccountId = meta.noro_buyer_account_id || meta.buyer_account_id || "";
  const externalRef = meta.marketplace_external_ref || meta.noro_checkout_ref || "";

  // Resolve external checkout ref → purchase intent id when needed.
  if ((!purchaseId || !(await deps?.repo?.getPurchaseIntent(purchaseId))) && externalRef && deps?.repo) {
    const byRef = await deps.repo.getPurchaseByExternalRef(externalRef);
    if (byRef) purchaseId = byRef.id;
  }

  if (!purchaseId || !buyerAccountId) {
    return {
      ok: false,
      code: "missing_purchase_mapping",
      message: "Webhook missing marketplace_purchase_id / noro_buyer_account_id metadata.",
    };
  }

  const amountCents =
    obj?.amount_total != null
      ? Number(obj.amount_total)
      : obj?.amount != null
        ? Number(obj.amount)
        : meta.amount_cents != null
          ? Number(meta.amount_cents)
          : undefined;

  try {
    const before = deps?.repo ? await deps.repo.getPurchaseIntent(purchaseId) : null;
    const purchase = await fulfillMarketplacePurchase({
      purchaseId,
      buyerAccountId,
      eventId: event.id,
      amountCents: Number.isFinite(amountCents as number) ? (amountCents as number) : undefined,
      outcome,
      deps,
    });
    return {
      ok: true,
      handled: true,
      purchaseId: purchase.id,
      outcome: purchase.status,
      duplicate: Boolean(before && before.status === purchase.status && before.status !== "PENDING_PAYMENT"),
    };
  } catch (e) {
    const code = (e as { code?: string }).code || "fulfillment_failed";
    return {
      ok: false,
      code,
      message: e instanceof Error ? e.message.slice(0, 200) : "fulfillment_failed",
    };
  }
}
