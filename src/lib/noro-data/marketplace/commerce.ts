/**
 * Marketplace commerce controls.
 *
 * Ledger checkout completes an entitlement without charging a card.
 * Stripe Connect for live card capture can layer on later; download + Data API
 * already require a COMPLETED purchase intent.
 */
export function marketplacePurchasesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NORO_MARKETPLACE_PURCHASES_ENABLED ?? "1").trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "off" && raw !== "disabled";
}

export function marketplacePurchaseMode(env: NodeJS.ProcessEnv = process.env): "ledger" | "disabled" {
  return marketplacePurchasesEnabled(env) ? "ledger" : "disabled";
}
