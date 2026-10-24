# Marketplace launch progress

**Updated:** 2026-10-23 (Africa/Casablanca)  
**Branch tip deployed:** `5ee37d2` (+ deploy commits) · PR #73  
**Production image:** `n0ro:deployment-01M5N58WP4SQ50H0BPG2Y883A3` · machine `80e9e05f1e4518` · version **94**

## Deploy outcome (2026-10-23)

| Environment | Status | Evidence |
|---|---|---|
| **PRODUCTION** `n0ro` | **DEPLOYED** | Health JSON below · routes non-404 |
| **STAGING** `n0ro-mp-staging` | **PROVISIONED / NOT HEALTHY** | App + volume created; machine exits — `DATABASE_URL` unset (start script requires Postgres). Needs dedicated staging DB attach. |

### PRODUCTION evidence

```text
GET https://n0ro.fly.dev/api/noro-data/marketplace/health
{"ok":true,"marketplace":{
  "purchasesEnabled":true,
  "purchaseMode":"ledger",
  "sellerUploadsOpen":true,
  "durableStore":"prisma",
  "storageRootConfigured":true,
  "storageRootExists":true,
  "webhookSecretConfigured":false,
  "productionRuntime":true,
  "blockers":[]
}}

Routes:
200 /api/noro-data/marketplace/health
200 /api/noro-data/marketplace/catalog
405 /api/noro-data/marketplace/checkout/webhook  (GET → method not allowed; POST expected)
401 /api/noro-data/marketplace/profile           (auth required)
200 /data/marketplace
200 https://n0ro.com/data/marketplace
```

DDL (PRODUCTION): `externalRef` column added, nullable YES.

Pilot flags (PRODUCTION):
- `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1`
- `NORO_MARKETPLACE_PURCHASES_ENABLED=1`
- `NORO_MARKETPLACE_PURCHASE_MODE=ledger` (no live card capture; **A7 live Stripe still OFF**)

### STAGING evidence

App `n0ro-mp-staging` · volume `n0ro_mp_staging_data` · image deployed.  
Uses `NORO_MARKETPLACE_ALLOW_MEMORY=1` for smoke only (no dedicated Postgres yet). Purchases/uploads closed on staging.

## Approvals used

A2-S, A2-P, A3, A4, A5, A6 — recorded from user deploy request (2026-10-23).  
**Still PENDING:** A1 (Stripe test webhook secret + marketplace `sk_test_` key), A7 live payments, A8 payouts, A9 legal, A10 drills, SUP, first real seller intro, interactive Google login PASS.

**2026-10-23 production-readiness code:** marketplace Stripe Checkout Session creator (test-key only), Connect Express onboarding prep (payouts still off), seller invitation pack (`FIRST_REAL_SELLER_ONBOARDING.md`), status (`PRODUCTION_READINESS_STATUS.md`). Live marketplace charges remain refused.

## What users can do now

1. Open https://n0ro.com/data/marketplace (sign in).
2. Create a **seller** profile → wait for admin verification (or use allowlist) → upload datasets.
3. Admin verifies sellers and publishes listings.
4. Buyers can purchase in **ledger** mode (entitlement without Stripe card).
5. Payouts: still “not yet available.”
6. Live Stripe cards: **not enabled**.

## Remaining for full Stripe test checkout

1. Configure Stripe **test** webhook → `https://n0ro.com/api/noro-data/marketplace/checkout/webhook`
2. Set `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` (A1)
3. Switch `NORO_MARKETPLACE_PURCHASE_MODE=stripe_test`

## Not done / do not claim

- Live payments (A7)
- Payouts (A8)
- Legal copy sign-off (A9)
- Production IDOR/restart drill (A10)
- Staging dedicated Postgres (optional hardening)

## PRODUCTION synthetic E2E pilot (2026-10-23)

**PASSED** — see `PILOT_E2E_REPORT.md` / `PILOT_E2E_EVIDENCE.json`.

- Dataset `mds_fbd66dd9b0a9e926` published then **withdrawn** (not left in public catalog)
- Purchase `mpur_313271c55c7c1516` ledger COMPLETED; download worked; revoked after withdraw
- Seller B IDOR download denied; rejected seller uploads denied
- Purchase mode remained `ledger` (no live charges); payouts `not_integrated`
- Browser email/password sign-in PASS; Google Sign-In NOT RUN

**Commercially ready: NOT claimed.**
