# N0RO Marketplace — production readiness status

Recorded **2026-10-23** (Africa/Casablanca). Production Fly app `n0ro` deployed to **v96** `deployment-01M5N85A9MFT7E0WMC8SB9XPAA` (machine `80e9e05f1e4518`, health check passing). Still **ledger**; payouts off.

## Status table

| Workstream | Configured | Real test | Blocked / pending |
|---|---|---|---|
| **Google OAuth** | **configured** — `/auth/google` → Supabase → Google; callback `https://www.n0ro.com/auth/callback`; site URL `https://www.n0ro.com` | **Provider reached: YES** (Playwright → Google “Sign in” for `fxyyzhqnznxudpvqluev.supabase.co`; screenshot `screens/09-prod-google-oauth-provider.png`). **Full login PASS: NO** (interactive Google account required) | Operator must complete one real Google browser sign-in → Seller Workspace (`/data/marketplace`), then logout + return |
| **Stripe Checkout (test)** | **implemented** — Sessions + live-key refusal + config API | **test checkout: NO** (waiting on your Test Secret key) | See `EXTERNAL_ACTIONS_REQUIRED.md` §1–3 |
| **Stripe webhook** | Fail-closed if secret missing / equals live secret; completion requires `stripe_test` | **local PASS** (80 marketplace tests); **prod secret: missing** | `EXTERNAL_ACTIONS_REQUIRED.md` §2 |
| **Seller balance / commission** | `calculateCommissionSplit` + `computeSellerBalance` on sales report | **unit PASS** | — |
| **Refunds / disputes** | Webhook → REFUNDED even if listing withdrawn; download denied | **local PASS** | Run Stripe test refund after §5 procedure |
| **Stripe Connect onboarding** | Express Account Link + status audit | **onboarding: NO** (needs test key) | §1 + §4 Connect enable |
| **Test payout** | `attemptSellerPayout` gated; default `payouts_disabled` | **not run** (correct) | A8 + flag only after you approve |
| **Real seller** | Process + invitation pack ready | **registered ✗** | Need your intro / contact for seller #1 — see `FIRST_REAL_SELLER_ONBOARDING.md` |
| Rights / upload / approve / publish | Pipeline + admin gates in production | **no real dataset** | After seller #1 joins |

## Production health (post-deploy v95)

```json
{
  "purchasesEnabled": true,
  "purchaseMode": "ledger",
  "sellerUploadsOpen": true,
  "durableStore": "prisma",
  "webhookSecretConfigured": false,
  "stripeTestKeyConfigured": false,
  "stripeTestKeyBlocker": "platform_live_key_refused_for_marketplace",
  "connectPayoutsEnabled": false,
  "blockers": []
}
```

Post-deploy smoke:

- `GET /api/noro-data/marketplace/health` → 200, fields above
- `GET /auth/google?next=/data/marketplace` → 307 Supabase Google authorize + `noro_oauth_next=/data/marketplace`
- `POST …/checkout/webhook` (no signature) → 503 (secret unconfigured; fail closed)
- `POST …/seller/connect` (anonymous) → 401
- Playwright Google provider smoke → Google Sign-In UI for Supabase project

Notes:

- Marketplace remains **ledger** (no card capture). Live marketplace mode is hard-refused in code.
- Platform `STRIPE_SECRET_KEY` is `sk_live_` with `NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true` for **non-marketplace** billing products. Marketplace intentionally **does not** use that live key (`stripeTestKeyBlocker` proves it).
- `externalRef` column is present on `NoroDataMarketplacePurchaseIntent`.

## Operator actions required (exact)

### Google

1. Confirm Supabase Auth → URL config includes:
   - Site URL: `https://www.n0ro.com`
   - Redirect allow list: `https://www.n0ro.com/auth/callback` (and `https://n0ro.com/auth/callback` if used)
2. Confirm Google Cloud OAuth client authorized JavaScript origins / redirect URIs for Supabase callback host `https://fxyyzhqnznxudpvqluev.supabase.co`
3. Complete one real Google sign-in in a browser to Seller Workspace; confirm session persists; logout; sign in again.

### Stripe test (safe activation sequence)

1. In Stripe Dashboard (**Test mode**), create Restricted or Secret key `sk_test_…`.
2. Add webhook endpoint: `https://www.n0ro.com/api/noro-data/marketplace/checkout/webhook`  
   Events: `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.funds_withdrawn`.
3. Set Fly secrets (do **not** enable live marketplace charges):

```bash
fly secrets set -a n0ro \
  NORO_MARKETPLACE_STRIPE_SECRET_KEY="sk_test_..." \
  NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET="whsec_..." \
  NORO_MARKETPLACE_PURCHASE_MODE="stripe_test"
```

4. Smoke: buyer purchase → Checkout URL → pay with Stripe test card `4242…` → webhook → COMPLETED entitlement → download.
5. Seller Connect: `POST /api/noro-data/marketplace/seller/connect` → complete Stripe-hosted onboarding in **test**.
6. **Stop.** Do not enable live keys or real payouts until you explicitly approve A7/A8 after reviewing results.

### Stripe requirements & expected fees (before real payouts)

| Requirement | Detail |
|---|---|
| Platform account | Complete Stripe business profile, bank account, beneficial ownership |
| Connect | Enable Stripe Connect (Express recommended) |
| Seller KYC | Collected by Stripe-hosted onboarding (identity, business, bank) |
| Legal | Marketplace ToS, seller agreement, privacy policy, chargeback/refund policy |
| Tax | 1099-K / local reporting path via Stripe or counsel |
| Approvals | A7 live payments + A8 payouts in `LAUNCH_APPROVALS.md` |
| Platform fee | Example **15%** (`noroBps=1500`) — not final commercial rate |
| Stripe fees | Typically **~2.9% + $0.30** USD per card charge; Connect/payout fees per Stripe country pricing — confirm in Dashboard |
| Reconciliation | `COMPLETED` − `REFUNDED` − dispute holds = transferable balance |

### First real seller

See `FIRST_REAL_SELLER_ONBOARDING.md`. Send the invitation (or introduce the seller). Do not treat synthetic pilot accounts as inventory.

## Safety constraints preserved

- No live marketplace charges enabled.
- No real payouts executed or claimed.
- No fabricated sellers/datasets.
- Unrelated Fly resources untouched.
