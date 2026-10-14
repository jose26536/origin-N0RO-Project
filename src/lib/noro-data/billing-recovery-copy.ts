/** Customer-facing recovery copy never interprets a redirect as payment success. */
export function billingRecoveryCopy(code: string | null) {
  if (code === 'cancel') return 'Card setup was not completed. Your account remains signed in. Resume or retry the selected product below; access starts only after Stripe confirms an eligible subscription and payment method.';
  if (code === 'transaction_not_allowed') return 'Stripe reported transaction_not_allowed. Ask your bank whether this card permits this recurring subscription setup, or use another eligible card. N0RO cannot override an issuer restriction. No trial access is granted by a declined card.';
  if (code === 'subscription_confirmation_pending') return 'Stripe confirmation is pending. Retry confirmation instead of creating another subscription.';
  if (code === 'checkout_reconciliation_required' || code === 'checkout_recovery_unavailable') return 'This Checkout needs reconciliation before another subscription can be created. Your account is preserved; contact support if retry remains unavailable.';
  if (code === 'trial_already_used') return 'This product trial has already been used. Manage your existing subscription below.';
  if (code === 'billing_subscription_exists') return 'An existing subscription or Checkout is already associated with this product. Resume it or manage your subscription.';
  return 'Billing is temporarily unavailable. Your account is preserved. Please retry shortly.';
}
