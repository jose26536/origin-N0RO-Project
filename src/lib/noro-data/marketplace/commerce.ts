/**
 * Marketplace commerce controls.
 *
 * Modes:
 * - disabled: no entitlements granted (production default via NORO_MARKETPLACE_PURCHASES_ENABLED=0)
 * - ledger: completes entitlement without charging a card (safe local/test fulfillment)
 * - stripe_test: creates PENDING_PAYMENT; completion via verified webhook or test-complete helper
 *
 * Live card capture is never enabled by marketplace env alone.
 */

export type MarketplacePurchaseMode = "disabled" | "ledger" | "stripe_test";

export function marketplacePurchasesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NORO_MARKETPLACE_PURCHASES_ENABLED ?? "0").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

/**
 * Purchase mode when purchases are enabled.
 * Default ledger (no Stripe). Set NORO_MARKETPLACE_PURCHASE_MODE=stripe_test for pending+webhook path.
 * Live Stripe mode is rejected — use platform billing products separately.
 */
export function marketplacePurchaseMode(env: NodeJS.ProcessEnv = process.env): MarketplacePurchaseMode {
  if (!marketplacePurchasesEnabled(env)) return "disabled";
  const mode = (env.NORO_MARKETPLACE_PURCHASE_MODE ?? "ledger").trim().toLowerCase();
  if (mode === "stripe_test" || mode === "stripe-test" || mode === "test") return "stripe_test";
  if (mode === "live" || mode === "stripe_live" || mode === "stripe-live") {
    // Hard refuse — marketplace must not silently go live.
    return "disabled";
  }
  return "ledger";
}

/** Test-only completion endpoint (no Stripe). Never enable in production. */
export function marketplaceTestCheckoutAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production" || env.FLY_APP_NAME?.trim()) return false;
  const raw = (env.NORO_MARKETPLACE_TEST_CHECKOUT ?? "").trim().toLowerCase();
  if (raw === "1" || raw === "true") return true;
  return Boolean(env.NODE_TEST_CONTEXT);
}
