/** Stripe's published test card. It cannot create a live charge. */
export const VERIFY_TEST_CARD = "4242424242424242";

export type VerifyTestCheckout =
  | {
      ok: true;
      mode: "test";
      trialStarted: true;
      liveCharge: false;
      card: "4242";
    }
  | {
      ok: false;
      liveCharge: false;
      code: "stripe_unconfigured" | "live_key_refused" | "test_card_required";
      message: string;
    };

function digits(cardNumber: string): string {
  return cardNumber.replace(/[\s-]/g, "");
}

/**
 * Decide whether a Verify trial may start.
 * A live key is refused. Only the 4242 test card is accepted, and only with a test key.
 * This function does not call Stripe and does not create a charge.
 */
export function verifyTestCheckout(input: { secretKey?: string; cardNumber: string }): VerifyTestCheckout {
  const key = (input.secretKey ?? "").trim();
  const card = digits(input.cardNumber);
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) {
    return {
      ok: false,
      liveCharge: false,
      code: "live_key_refused",
      message: "A live Stripe key cannot start this Verify trial. No charge was created.",
    };
  }
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) {
    return {
      ok: false,
      liveCharge: false,
      code: "stripe_unconfigured",
      message: "A Stripe test key is required. No charge was created.",
    };
  }
  if (card !== VERIFY_TEST_CARD) {
    return {
      ok: false,
      liveCharge: false,
      code: "test_card_required",
      message: "Use the Stripe test card 4242 4242 4242 4242. No charge was created.",
    };
  }
  return { ok: true, mode: "test", trialStarted: true, liveCharge: false, card: "4242" };
}
