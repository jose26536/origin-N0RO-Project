/**
 * NORO Verify Stripe catalog mapping.
 * Price IDs are not secrets; secrets stay in STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET.
 * Never put a LIVE price into a TEST-mode Checkout Session.
 */
export const VERIFY_PRODUCT_NAME = "NORO Verify";
export const VERIFY_PAID_CHECKS_PER_MONTH = 50;
export const VERIFY_MONTHLY_USD = 39;

/** LIVE catalog (operator-created). */
export const LIVE_VERIFY_PRODUCT_ID = "prod_VKx3DO0f7ZDKCS";
export const LIVE_VERIFY_PRICE_ID = "price_1UKH9mRqPdHqbYeAxUNmQKJP";

/**
 * TEST catalog created via Stripe TEST API for this loop.
 * Override with STRIPE_VERIFY_PRICE_ID_TEST when rotating.
 */
export const TEST_VERIFY_PRODUCT_ID_DEFAULT = "prod_VKxGi5AKSAeNIM";
export const TEST_VERIFY_PRICE_ID_DEFAULT = "price_1UKHMSRqPdHqbYeAKhUPRKjS";

export function verifyPriceIdForMode(
  mode: "test" | "live" | "unset",
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (mode === "test") {
    return (
      env.STRIPE_VERIFY_PRICE_ID_TEST?.trim() ||
      env.STRIPE_VERIFY_PRICE_ID?.trim() ||
      TEST_VERIFY_PRICE_ID_DEFAULT
    );
  }
  if (mode === "live") {
    return (
      env.STRIPE_VERIFY_PRICE_ID_LIVE?.trim() ||
      // Only use generic STRIPE_VERIFY_PRICE_ID in live if it is the known live id
      // or an explicit live override — never silently use a test id in live.
      (env.STRIPE_VERIFY_PRICE_ID?.trim() === LIVE_VERIFY_PRICE_ID
        ? LIVE_VERIFY_PRICE_ID
        : env.STRIPE_VERIFY_PRICE_ID_LIVE?.trim()) ||
      LIVE_VERIFY_PRICE_ID
    );
  }
  return null;
}

export function verifyProductIdForMode(
  mode: "test" | "live" | "unset",
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (mode === "test") {
    return env.STRIPE_VERIFY_PRODUCT_ID_TEST?.trim() || TEST_VERIFY_PRODUCT_ID_DEFAULT;
  }
  if (mode === "live") {
    return env.STRIPE_VERIFY_PRODUCT_ID_LIVE?.trim() || LIVE_VERIFY_PRODUCT_ID;
  }
  return null;
}
