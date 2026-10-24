# Stripe Test Mode E2E — BLOCKED (preflight)

**Date:** 2026-10-24 (Africa/Casablanca)  
**App:** Fly `n0ro` machine `80e9e05f1e4518` · version **97** · image `deployment-01M5N85A9MFT7E0WMC8SB9XPAA`  
**Verdict:** **STOPPED at Phase 1** — credentials on the running machine are invalid / incomplete. No checkout, webhook fulfillment, or synthetic inventory was created. Live payments and payouts remain off.

## Phase 1 — Preflight (no secret values printed)

| Check | Result |
|---|---|
| `NORO_MARKETPLACE_PURCHASES_ENABLED` | `1` (PASS) |
| `NORO_MARKETPLACE_PURCHASE_MODE` | `ledger` (not yet `stripe_test`) |
| `NORO_MARKETPLACE_PAYOUTS_ENABLED` | unset (PASS — payouts off) |
| Platform `STRIPE_SECRET_KEY` prefix | `sk_live_` (platform billing; marketplace must not use it) |
| `NORO_STRIPE_LIVE_CHECKOUT_ENABLED` | `true` (platform Verify/billing — **not** marketplace) |
| Running `NORO_MARKETPLACE_STRIPE_SECRET_KEY` | **FAIL** — prefix `whsec_…` (webhook signing secret format), **not** `sk_test_` · len≈38 |
| Running `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` | **FAIL** — **empty** |
| Fly secrets list | Both marketplace Stripe secrets marked **`Staged`** — *“2 secrets not deployed”* |
| `GET /health` | `stripeTestKeyConfigured=false`, blocker `marketplace_key_unrecognized`, `webhookSecretConfigured=false`, `readyForStripeTestCheckout=false` |
| `GET /config` | Same; `liveKeysRejected=true`, `payoutsEnabled=false` |
| Live marketplace charges | Disabled (mode ledger; live marketplace mode refused in code) |
| Live marketplace payouts | Disabled |

### Exact issue (do not recreate unless you confirm values are wrong)

1. **Wrong type in Secret Key slot (running):** `NORO_MARKETPLACE_STRIPE_SECRET_KEY` currently starts with `whsec_` — that is a **webhook signing secret**, not a Stripe API Secret key. Code expects `sk_test_…` → reports `marketplace_key_unrecognized`.
2. **Webhook secret missing (running):** `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` is empty on the machine.
3. **Staged but not deployed:** Fly shows `NORO_MARKETPLACE_STRIPE_SECRET_KEY` and `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` as **Staged**. They are **not** on the running machine until `fly secrets deploy -a n0ro`.

I did **not** replace credentials, did **not** enable `stripe_test`, and did **not** invent secret values.

## Phases 2–5

| Phase | Status |
|---|---|
| 2 Enable test checkout | **BLOCKED** |
| 3 Buyer journey / Checkout / webhook / download / refund / dispute | **BLOCKED** |
| 4 Connect Express test | **BLOCKED** (needs valid `sk_test_`) |
| 5 Cleanup synthetic listings | **N/A** (none created) |

## Exact actions required from you

**Option A — if the Staged values are already correct (`sk_test_` + `whsec_`):**

```bash
fly secrets deploy -a n0ro
```

Then tell me to resume. I will re-check prefixes only (`sk_test_` / `whsec_`), set `NORO_MARKETPLACE_PURCHASE_MODE=stripe_test` only if preflight passes, and run the E2E.

**Option B — if Staged values are also wrong (Secret Key still a `whsec_`):**

```bash
fly secrets set -a n0ro \
  NORO_MARKETPLACE_STRIPE_SECRET_KEY="sk_test_..." \
  NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET="whsec_..."
# ensure deploy completes (secrets set usually deploys; if Status=Staged again:)
fly secrets deploy -a n0ro
```

Do **not** put the webhook signing secret into `NORO_MARKETPLACE_STRIPE_SECRET_KEY`.

## Final answers (current)

1. Stripe Test Checkout completed? **NO — BLOCKED**  
2. Webhook received + signature verified? **NO — BLOCKED**  
3. Buyer entitlement granted? **NO — BLOCKED**  
4. Download authorization? **NO — BLOCKED**  
5. Refund / dispute? **NO — BLOCKED**  
6. Connect Express Test ready? **NO — BLOCKED** (no valid test API key on machine)  
7. Live payments / payouts still disabled? **YES**  
8. Before first REAL seller publishes? Fix secrets + deploy → complete this Stripe Test E2E → Google login PASS → real seller intro + rights/admin approve (see prior onboarding docs)

This is **not** a real customer transaction and **not** marketplace traction.
