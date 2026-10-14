import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billingRecoveryCopy } from './billing-recovery-copy';
test('cancel recovery preserves account and never grants redirect-based access', () => { assert.match(billingRecoveryCopy('cancel'), /account remains signed in/); assert.match(billingRecoveryCopy('cancel'), /only after Stripe confirms/); });
test('issuer restriction is described without promising acceptance or asserting bank root cause', () => { assert.match(billingRecoveryCopy('transaction_not_allowed'), /Ask your bank/); assert.match(billingRecoveryCopy('transaction_not_allowed'), /cannot override/); });
test('uncertain checkout cannot encourage another subscription', () => { assert.match(billingRecoveryCopy('checkout_reconciliation_required'), /before another subscription/); assert.match(billingRecoveryCopy('subscription_confirmation_pending'), /instead of creating another/); });
