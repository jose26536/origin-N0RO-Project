# N0RO Marketplace — seller & review operations

Operational guide for invite-only seller launches. **Production uploads and live payments stay disabled until explicit release authorization.**

## Roles

| Role | Who | Capabilities |
|---|---|---|
| Seller (UNVERIFIED) | Self-registered | Profile only — **cannot** create/import datasets |
| Seller (VERIFIED) or allowlisted | Admin-approved / `NORO_MARKETPLACE_SELLER_ALLOWLIST` | Create, import, quality, rights, product, withdraw/delete |
| Buyer | Self-registered | Catalog browse; purchase only when purchases enabled |
| Admin / operator | Marketplace admin role or internal operator | Seller verify, review queue, publish, takedown |

## Seller onboarding

1. User signs in and creates a marketplace profile with role `seller` (`PUT /api/noro-data/marketplace/profile`).
2. Profile starts as `verificationStatus=UNVERIFIED` (unless account id is on `NORO_MARKETPLACE_SELLER_ALLOWLIST`).
3. Admin verifies via UI (Admin → Seller verification) or `POST /api/noro-data/marketplace/admin/sellers/{accountId}` with `{ "status":"VERIFIED", "reason":"…" }`.
4. In production, uploads also require `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1` **or** allowlist membership.
5. Seller completes steps: describe → import (CSV/JSON/XLSX/API) → quality accept → product listing → rights attestation → wait for admin publish.

### Supported upload formats

| Format | Max size | Notes |
|---|---|---|
| `.csv` | 25 MiB | Magic-byte / MIME checks; formula neutralization on export |
| `.json` | 25 MiB | Array or object-of-arrays |
| `.xlsx` | 25 MiB | OOXML ZIP signature required; corrupt files → `unsupported_format` |
| HTTPS API | same limits | Public http(s) only; SSRF-blocked private hosts |

Quotas (defaults): 25 datasets / seller, 250 MiB aggregate storage, 20 imports / hour.

## Review operations

1. Open `/data/marketplace` → Admin.
2. Separate gates: quality (`PASS` or audited `accept_quality_warn`) and legal (`approve` → `APPROVED`).
3. Automated rights scan **never** claims ownership certainty; max automated status is evidence review.
4. `publish` only when both gates pass. Sellers **cannot** approve, publish, or otherwise moderate their own datasets (`self_review_forbidden`).
5. Document every decision with reason ≥ 8 characters (audited).
6. `request_evidence` / `request_changes` keeps legal pending; seller uses lifecycle `resubmit` then re-imports on the **same** dataset id (no duplicate listing).

## Catalog discovery

`GET /api/noro-data/marketplace/catalog` — published only. Query filters: `q`, `minPriceCents`, `maxPriceCents`, `qualityMin`, `format`, `seller`, `category`, `updatedAfter`. Each listing exposes `checkoutPriceCents` (must match server purchase amount).

## Downloads

1. Entitled buyer: `POST …/datasets/{id}/download` (direct) or `…/download/grant` for a short-lived HMAC token (`NORO_MARKETPLACE_DOWNLOAD_SECRET` / auth secret).
2. Redeem: `POST …/datasets/{id}/download/redeem` with `{ "token": "…" }` (TTL default 300s).
3. Takedown/withdraw revokes entitlements; grants fail on redeem after revocation.

## Local test & migration commands

```bash
# Marketplace unit + security + webhook + recovery + acceptance
node --import tsx --test src/lib/noro-data/marketplace/*.test.ts

# Optional Prisma persistence (fresh local DB only)
export NORO_MARKETPLACE_TEST_DATABASE_URL="postgresql://…/noro_mp_test"
node --import tsx --test src/lib/noro-data/marketplace/persistence.test.ts

# Local migrations (never run against production without authorization)
npx prisma migrate deploy
# or: npx prisma db push   # local scratch only
```

Cleanup helper defaults to **dry-run** (`dryRun !== false`). Pass `dryRun: false` only when intentionally deleting `DELETED` orphan dirs.

## Takedown / withdraw / delete

| Action | Who | Effect |
|---|---|---|
| Complaint | Authenticated user | Audit only — does not auto-unpublish |
| Admin takedown (`suspend` / `takedown`) | Admin | Listing `SUSPENDED`; **entitlements revoked**; downloads blocked |
| Seller withdraw | Owner | `WITHDRAWN`; entitlements revoked; files kept |
| Seller delete | Owner | `DELETED`; private files removed; must withdraw if was published |

Policy: after takedown/withdraw, prior `COMPLETED` purchases become `REVOKED` and downloads return `dataset_unavailable`.

## Purchases (safe modes)

| Env | Meaning |
|---|---|
| `NORO_MARKETPLACE_PURCHASES_ENABLED=0` | Default — purchase disabled |
| `=1` + `NORO_MARKETPLACE_PURCHASE_MODE=ledger` | Completes entitlement without card charge (test/controlled only) |
| `=1` + `PURCHASE_MODE=stripe_test` | Creates `PENDING_PAYMENT`; complete via signed webhook / fulfill / non-prod test-complete |
| `live` mode | **Rejected** by marketplace commerce — never enabled here |

### Stripe test webhook

- Endpoint: `POST /api/noro-data/marketplace/checkout/webhook`
- Secret: `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` (preferred) or `STRIPE_WEBHOOK_SECRET_TEST`
- Live Stripe events always rejected (`livemode=true`)
- Required Checkout metadata: `marketplace_purchase_id`, `noro_buyer_account_id` (optional `marketplace_external_ref`)
- Handles completed / expired / refunded; duplicate `event.id` is idempotent

### Production schema note (`externalRef`)

Read-only Fly inspect (2026-10-21): column **absent**. Additive SQL prepared in
`prisma/migrations/20261021230000_marketplace_purchase_external_ref/migration.sql`
and documented in `MARKETPLACE_EXTERNAL_REF_DDL.md`. **Do not apply without authorization.**

Payouts/settlement are **not integrated**. Seller sales report returns `payoutStatus: not_integrated`, platform fee / net / settlement status, and a reconcileable `ledger` (COMPLETED minus refunded volume). UI must show **“Payouts are not yet available.”** External payout provider + KYC/business prerequisites are still required before any settlement work.

### Post-deploy verification (after authorized deploy only)

1. `GET /api/noro-data/marketplace/health` — `ready` / blockers, `durableStore`, `purchasesEnabled=false` until authorized.
2. Confirm seller uploads remain closed unless allowlist/`SELLER_UPLOADS_OPEN`.
3. Confirm Stripe live mode rejected; webhook secret present only for `stripe_test`.
4. Spot-check catalog returns published listings only; attempt purchase with purchases disabled → 403.
5. Do **not** run production restart drills or IDOR probes against live buyer data without a security window.

### Health

`GET /api/noro-data/marketplace/health` — flags, durable store mode, storage configured/exists, webhook secret boolean, blockers. No secrets.

## Incident checklist

1. Suspend listing (admin takedown) with documented reason.
2. Confirm entitlements revoked (audit `entitlements_revoked`).
3. Confirm catalog no longer lists the dataset.
4. Confirm buyer download/API returns unavailable.
5. Optionally ask seller to delete private files after withdraw.
6. Preserve audit trail — there is no audit mutation/delete API.

## Environment flags (seller release)

| Variable | Safe default | Release note |
|---|---|---|
| `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN` | `0` | Set `1` only when inviting sellers |
| `NORO_MARKETPLACE_SELLER_ALLOWLIST` | empty | Comma-separated account ids |
| `NORO_MARKETPLACE_PURCHASES_ENABLED` | `0` | Keep off until checkout authorized |
| `NORO_MARKETPLACE_PURCHASE_MODE` | unset/`ledger` | `stripe_test` for pending+webhook; `live` rejected |
| `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` | unset | Required for stripe_test webhook verification |
| `NORO_MARKETPLACE_STRIPE_SECRET_KEY` | unset | Dedicated `sk_test_…` for marketplace Checkout + Connect prep. Live keys refused. Falls back to platform `STRIPE_SECRET_KEY` only when that key is already test. |
| `NORO_DATA_ROOT` | `/data` on Fly | Required in production |

### Stripe test Checkout Sessions

When `PURCHASE_MODE=stripe_test` and a marketplace-safe test key is present, `POST …/datasets/:id/purchase` creates a PENDING intent **and** a Stripe Checkout Session (`checkoutUrl` in the JSON response). The Seller Workspace redirects the browser to that URL. Entitlement is granted only after the signed webhook fulfills `checkout.session.completed`.

### Stripe Connect prep (payouts still off)

`POST /api/noro-data/marketplace/seller/connect` with `{ "action": "start" | "refresh" | "status" }` creates/refreshes an Express Account Link in **test** mode for approved sellers. `payoutsEnabled` remains `false` until A7/A8.

### Config checklist (no secrets)

`GET /api/noro-data/marketplace/config` — missing credential instructions, `readyForStripeTestCheckout`, payout flag status.

### Seller payout route (disabled by default)

`POST /api/noro-data/marketplace/seller/payout` `{ "amountCents": N }` → `payouts_disabled` unless `NORO_MARKETPLACE_PAYOUTS_ENABLED=1` **and** `PURCHASE_MODE=stripe_test` **and** marketplace test Secret key. See `reports/noro-data/STRIPE_TEST_PROCEDURE.md`.

| Variable | Safe default | Release note |
|---|---|---|
| `NORO_MARKETPLACE_PAYOUTS_ENABLED` | unset/`0` | Keep off until A8 |
| `NORO_MARKETPLACE_STRIPE_SECRET_KEY` | unset | Dedicated Test Secret key for Checkout + Connect |

## Do not

- Upload synthetic tests to production volumes.
- Enable live Stripe for marketplace without explicit authorization.
- Treat AI/rights scanner output as legal ownership proof.
- Merge/deploy from this doc alone — follow release approval.
