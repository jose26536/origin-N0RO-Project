# Exact remaining external actions (operator)

Nothing below can be completed by the agent without your credentials or decisions. Production stays on **ledger**; live charges/payouts remain off.

## 1. Stripe Test Secret key (required for Checkout + Connect)

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_SECRET_KEY="<paste Test Secret key from Stripe Dashboard>"
```

Source: Stripe Dashboard → **Test mode ON** → Developers → API keys → Secret key.

## 2. Stripe Test webhook signing secret (required for entitlement after pay)

1. Stripe Dashboard → Test mode → Developers → Webhooks → Add endpoint  
   `https://www.n0ro.com/api/noro-data/marketplace/checkout/webhook`  
   Events listed in `STRIPE_TEST_PROCEDURE.md` §2.
2. Copy Signing secret.

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET="<paste whsec signing secret>"
```

Must **not** equal `STRIPE_LIVE_WEBHOOK_SECRET`.

## 3. Switch purchase mode (only after 1 + 2)

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_PURCHASE_MODE=stripe_test
```

Verify: `curl -sS https://www.n0ro.com/api/noro-data/marketplace/config` → `readyForStripeTestCheckout: true`.

## 4. Enable Stripe Connect (Dashboard)

Stripe Dashboard → Settings → Connect → enable Express (Test mode). No Fly secret; required before seller Connect links succeed.

## 5. Interactive Google OAuth PASS

Follow `GOOGLE_OAUTH_BROWSER_TEST.md` Tests A–C with your Google account. Reply PASS/FAIL + final URL.

## 6. First real seller intro

Fill the contact block in `FIRST_REAL_SELLER_ONBOARDING.md` (or warm-intro the seller). Do not ask the agent to invent contacts.

## 7. Before live money (do not do yet)

- Record **A7** (live payments) and **A8** (payouts) in `LAUNCH_APPROVALS.md`
- Only then consider live keys / `NORO_MARKETPLACE_PAYOUTS_ENABLED=1`

## Do not set yet

| Secret / flag | Why |
|---|---|
| `NORO_MARKETPLACE_PAYOUTS_ENABLED=1` | Payouts gated; leave unset |
| Marketplace Live Secret key | Code refuses; would break test path |
| `NORO_MARKETPLACE_PURCHASE_MODE=live` | Hard-refused (maps to disabled) |
