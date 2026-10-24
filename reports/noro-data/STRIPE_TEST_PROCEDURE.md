# Stripe test procedure — Marketplace (exact Dashboard steps)

**Keep production on `NORO_MARKETPLACE_PURCHASE_MODE=ledger` until steps 1–4 are done.**  
Live charges and `NORO_MARKETPLACE_PAYOUTS_ENABLED` stay off until you explicitly approve A7/A8.

## 1. Create Stripe Test secret key

1. Open [Stripe Dashboard](https://dashboard.stripe.com) → toggle **Test mode** ON (top-right).
2. Developers → **API keys**.
3. Reveal **Secret key** (`sk_test_…`). Copy it.
4. Set Fly secret (do **not** put `sk_live_` here):

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_SECRET_KEY="sk_test_PASTE"
```

## 2. Create Test webhook endpoint

1. Stripe Dashboard (still **Test mode**) → Developers → **Webhooks** → **Add endpoint**.
2. Endpoint URL:

```
https://www.n0ro.com/api/noro-data/marketplace/checkout/webhook
```

3. Select events (exact):
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `payment_intent.payment_failed`
   - `charge.refunded`
   - `charge.dispute.created`
   - `charge.dispute.funds_withdrawn`
4. Add endpoint → open it → **Reveal** Signing secret (`whsec_…`).
5. Set Fly secret (must **not** equal `STRIPE_LIVE_WEBHOOK_SECRET`):

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET="whsec_PASTE"
```

## 3. Enable Connect (Test) for seller onboarding prep

1. Stripe Dashboard → Settings → **Connect** → get started / enable (Express).
2. Stay in Test mode. No live payouts.

## 4. Switch marketplace purchase mode (only after 1–2)

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_PURCHASE_MODE=stripe_test
```

Verify:

```bash
curl -sS https://www.n0ro.com/api/noro-data/marketplace/health
curl -sS https://www.n0ro.com/api/noro-data/marketplace/config
```

Expect: `purchaseMode=stripe_test`, `stripeTestKeyConfigured=true`, `webhookSecretConfigured=true`, `readyForStripeTestCheckout=true`, `connectPayoutsEnabled=false`.

## 5. Buyer test Checkout (card)

1. Sign in as a buyer (Google) → open a **PUBLISHED** listing priced ≥ $0.50.
2. Accept terms → Purchase. Browser should redirect to Stripe Checkout.
3. Pay with test card `4242 4242 4242 4242`, any future expiry, any CVC, any ZIP.
4. Confirm webhook Delivery in Stripe Dashboard → Marketplace endpoint → `checkout.session.completed` **200**.
5. Confirm download/API works for that buyer; second buyer without purchase is denied.

## 6. Failed payment

1. Use test card `4000000000000002` (decline) or abandon Checkout until session expires.
2. Expect purchase stays non-COMPLETED (cancelled/pending); download denied.

## 7. Refund / dispute

1. In Stripe Dashboard (Test), refund the successful charge (or create a test dispute).
2. Confirm webhook → purchase `REFUNDED`; seller balance `refundedGrossCents` increases; buyer download denied.

## 8. Seller Connect onboarding (test)

1. As VERIFIED seller: `POST /api/noro-data/marketplace/seller/connect` with `{ "action": "start" }`.
2. Open returned `onboardingUrl`, complete Stripe Express test onboarding.
3. `{ "action": "refresh" }` → inspect flags. **N0RO `payoutsEnabled` remains false.**

## 9. Test payout (only after you approve A8)

Do **not** run until A8 is recorded. Then:

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_PAYOUTS_ENABLED=1
```

(Requires `PURCHASE_MODE=stripe_test` + `sk_test_`.)  
`POST /api/noro-data/marketplace/seller/payout` with `{ "amountCents": 100 }` creates a **test** Transfer only. Leave flag unset/0 otherwise — route returns `payouts_disabled`.

## Fail-closed guarantees (already in code)

| Condition | Behavior |
|---|---|
| Missing webhook secret | HTTP 503 `webhook_unconfigured` |
| Webhook secret == live secret | Treated as unconfigured |
| `livemode: true` event | Rejected |
| Marketplace `sk_live_` key | Checkout/Connect/webhook refuse |
| Platform `sk_live_` without marketplace test key | Checkout blocked (`platform_live_key_refused_for_marketplace`) |
| Completion webhook while `ledger` | `stripe_test_required` |
| Payouts flag unset | `payouts_disabled` |
