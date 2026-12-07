/**
 * Client-safe checks for the billing buttons. The server (billing.ts) decides the
 * Stripe mode from the secret key and enforces every rule; these only decide
 * whether the UI offers checkout.
 */
export type BillingModeSnapshot = { mode?: string | null; configured?: boolean | null } | null | undefined;

/** Checkout is offered in live mode and in Stripe test mode, never when billing is unset. */
export function checkoutAvailable(billing: BillingModeSnapshot): boolean {
  return Boolean(billing?.configured) && (billing?.mode === "live" || billing?.mode === "test");
}

/** True when checkout runs on Stripe test keys: test cards only, no real charges. */
export function isTestBilling(billing: BillingModeSnapshot): boolean {
  return Boolean(billing?.configured) && billing?.mode === "test";
}

export const TEST_BILLING_NOTICE =
  "Test mode: payments run on Stripe test keys. No real card is charged. Use test card 4242 4242 4242 4242 with any future date and any CVC.";
