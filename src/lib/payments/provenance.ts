/**
 * Payment provenance on current main.
 *
 * Invoice.status "paid" / Project.status "building" are commercial-unlock
 * flags written by completeCheckoutForProject → markProjectPaidAfterCheckout.
 * That path does not call a payment provider. Do not treat those DB values
 * as a verified external payment.
 */

export const TEST_MODE_PAYMENT_NOTICE =
  "TEST MODE — No real payment is processed.";

export const TEST_INTERNAL_MARK_PAID = "TEST_INTERNAL_MARK_PAID" as const;
export const VERIFIED_EXTERNAL_PAYMENT = "VERIFIED_EXTERNAL_PAYMENT" as const;

export type PaymentProvenance =
  | typeof TEST_INTERNAL_MARK_PAID
  | typeof VERIFIED_EXTERNAL_PAYMENT;

export type MarkPaidResult = {
  ok: true;
  status: string;
  provenance: typeof TEST_INTERNAL_MARK_PAID;
  providerVerified: false;
};

/**
 * Classify a recorded payment. A provider event id is required before a
 * row may be called VERIFIED_EXTERNAL_PAYMENT. Local "paid" is never enough.
 */
export function classifyPaymentProvenance(input?: {
  invoiceStatus?: string | null;
  projectStatus?: string | null;
  providerEventId?: string | null;
}): PaymentProvenance {
  const provider = input?.providerEventId?.trim();
  if (provider) return VERIFIED_EXTERNAL_PAYMENT;
  return TEST_INTERNAL_MARK_PAID;
}

export function isProviderVerifiedPayment(input?: {
  invoiceStatus?: string | null;
  projectStatus?: string | null;
  providerEventId?: string | null;
}): boolean {
  return classifyPaymentProvenance(input) === VERIFIED_EXTERNAL_PAYMENT;
}

export function testMarkPaidResult(status = "building"): MarkPaidResult {
  return {
    ok: true,
    status,
    provenance: TEST_INTERNAL_MARK_PAID,
    providerVerified: false,
  };
}
