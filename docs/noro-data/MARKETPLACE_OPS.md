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
4. `publish` only when both gates pass. Sellers cannot publish themselves.
5. Document every decision with reason ≥ 8 characters (audited).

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

Payouts/settlement are **not integrated**. Seller sales report shows illustrative shares only (`payoutStatus: not_integrated`).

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
| `NORO_DATA_ROOT` | `/data` on Fly | Required in production |

## Do not

- Upload synthetic tests to production volumes.
- Enable live Stripe for marketplace without explicit authorization.
- Treat AI/rights scanner output as legal ownership proof.
- Merge/deploy from this doc alone — follow release approval.
