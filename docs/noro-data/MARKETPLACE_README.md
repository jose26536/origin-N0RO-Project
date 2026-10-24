# N0RO Data Marketplace (vertical slice)

Authenticated seller / buyer / admin marketplace with **deny-by-default seller approval**, owner onboarding, private storage, **6-agent pipeline** (inspect → clean → entity resolve → enrich → quality/rights gate → product builder), owner quality accept/reprocess, commercial product listing, Trust Scanner rights review, publish gates, withdraw/delete lifecycle, and **purchases disabled by default**.

Product contract (Darija/EN): `MARKETPLACE_PRODUCT_FLOW.md`
Operations: `MARKETPLACE_OPS.md`

**UI:** `/data/marketplace`
**API base:** `/api/noro-data/marketplace`

## Persistence

| Layer | Store |
|---|---|
| Profiles, datasets, imports metadata, scan reports, rights reports, evidence metadata, WARN acceptance, publication status, audits, purchase intents | **Prisma** `NoroDataMarketplace*` when durable mode is selected |
| Raw upload / evidence **bytes** | Private disk under `$NORO_DATA_ROOT/marketplace/{accountId}/{datasetId}/` (never bulk-loaded into DB rows) |
| Memory fallback | Unit tests / local only — **forbidden in production** unless `NORO_MARKETPLACE_ALLOW_MEMORY=1` |

### Production repository selection (actual)

On Fly (`fly.toml`): `NODE_ENV=production`, `FLY_APP_NAME=n0ro`, `DATABASE_URL` set → `shouldUsePrismaMarketplace()` is **true** → Prisma repository.

If `DATABASE_URL` is missing or `NORO_MARKETPLACE_STORE=memory` without break-glass, `getMarketplaceRepository()` **throws** (`marketplace_requires_durable_store` / `marketplace_memory_forbidden`) and HTTP returns **503**. There is no silent in-memory fallback in production.

### Raw file storage

| Environment | `NORO_DATA_ROOT` | Persistent? |
|---|---|---|
| Local default | `.noro-data` under cwd | Dev only |
| Tests | temp dir | Ephemeral |
| Production (Fly) | `/data` via volume `n0ro_data` (`fly.toml` mount) | **Yes** across restarts (single-machine volume) |

Production refuses marketplace file writes if `NORO_DATA_ROOT` is unset (`marketplace_storage_unconfigured`). Multi-machine Fly scaling without shared volume remains a residual ops risk (volume attaches to one machine).

Env:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres URL (required in production) |
| `NORO_MARKETPLACE_STORE` | `memory` \| `prisma` (optional; memory blocked in production) |
| `NORO_MARKETPLACE_ALLOW_MEMORY` | `1` emergency only |
| `NORO_DATA_ROOT` | Private file root (`/data` in production) |
| `NORO_MARKETPLACE_TEST_DATABASE_URL` | Loopback Postgres for persistence tests |
| `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN` | `1` to allow VERIFIED sellers in production (default closed) |
| `NORO_MARKETPLACE_SELLER_ALLOWLIST` | Comma-separated account ids pre-approved to sell |
| `NORO_MARKETPLACE_PURCHASES_ENABLED` | `1` to enable purchase path (default `0`) |
| `NORO_MARKETPLACE_PURCHASE_MODE` | `ledger` \| `stripe_test` (`live` rejected) |

Migration: `prisma/migrations/20261019233000_noro_data_marketplace/` — additive `NoroData*` DDL for `apply-noro-data-sql.js`.
**Do not apply to production** until an explicit ops decision. See `MARKETPLACE_PRODUCTION_MIGRATION.md`.

## Local setup

```bash
npm install
npx prisma generate

# Unit / gate tests (memory)
npx tsx --test src/lib/noro-data/marketplace/marketplace.test.ts

# Persistence E2E (isolated loopback DB only)
export NORO_MARKETPLACE_TEST_DATABASE_URL='postgresql://USER:PASS@127.0.0.1:5432/noro_marketplace_test'
npx tsx --test src/lib/noro-data/marketplace/persistence.test.ts
```

No Stripe keys, paid scanners, or cloud AI are required.

## Roles

| Role | Capabilities |
|---|---|
| `seller` (UNVERIFIED) | Profile only |
| `seller` (VERIFIED / allowlisted) | Create datasets, import, pipeline, quality, product listing, rights, evidence, withdraw/delete, sales report (no payouts) |
| `buyer` | Browse `PUBLISHED` catalog; purchase/download gated |
| `admin` | Verify sellers; review queue; approve rights; **accept_quality_warn**; publish/suspend/takedown; audit trail |

Authorization is enforced server-side. Admin self-signup is blocked. Sellers cannot self-verify or self-publish.

## Dataset lifecycle / gates

`UPLOADED` → `SCANNING` → `REVIEW_REQUIRED` | `BLOCKED` → `APPROVED` → `PUBLISHED` | `SUSPENDED` | `WITHDRAWN` | `DELETED`

- **qualityStatus** and **legalStatus** stay separate.
- Quality **FAIL** never publishes.
- Quality **WARN** requires explicit audited `accept_quality_warn` (reason ≥ 8 chars). Legal `approve` does **not** accept WARN and does **not** invent confirmed redistribution rights by itself (human decision is recorded as APPROVED legal status only after reviewer action).
- Unresolved rights remain unpublished.
- Re-import clears WARN acceptance and re-scans.
- Every admin action requires a reason and appends an audit row.

## Import

- **CSV**, **JSON**, and **Excel (.xlsx)**: supported (streaming CSV, first-sheet XLSX via exceljs, size/row/column limits, signature checks, formula neutralization, tenant-isolated private storage, cancel/cleanup).
- **API connection**: `POST .../datasets/{id}/api-source` with `{ url, bearerToken?, format? }` — public HTTPS JSON/CSV feeds only (SSRF-safe).

## Trust Scanner + agent pipeline

**Agents (local deterministic; no paid cloud AI):** Data Inspector → Data Cleaner → Entity Resolution → Enrichment & Verification → Quality & Rights Gate → Data Product Builder.

**Quality:** score + processed row counts; original upload preserved; processed CSV versioned on disk; modification log for reversibility.
**Rights:** seller claims vs automated hints vs unresolved questions; human approval required — AI alone cannot approve legal sellability.
**Owner:** `POST .../owner-quality` `{ decision: "accept" | "reprocess" }`.
**Product:** `PUT .../product` price, licence, delivery modes (csv/json/api), one-time vs subscription.
**Revenue example (not final):** 15% N0RO / 85% owner (`EXAMPLE_REVENUE_SHARE`).

## API (summary)

- Profile: `GET/PUT /api/noro-data/marketplace/profile`
- Seller: `GET/POST .../seller/datasets`, `GET .../datasets/{id}`, `POST .../import`, `POST .../import/{importId}/cancel`, `POST .../owner-quality`, `PUT .../product`, `PUT .../rights`, `POST .../evidence`
- Catalog: `GET .../catalog`
- Buyer commerce: `POST .../purchase` → ledger `COMPLETED` when `NORO_MARKETPLACE_PURCHASES_ENABLED=1` (default); `POST .../download` `{ format: csv|json }`; Data API `GET .../v1/datasets/{id}/records?q=&field=&contains=&limit=&offset=`
- Seller API source: `POST .../datasets/{id}/api-source`
- Complaints: `POST .../datasets/{id}/complaint` `{ reason }` (append-only; does not auto-unpublish)
- Admin: `GET .../admin/queue`, `POST .../admin/datasets/{id}/review` with `{ action, reason }`
  (`takedown` aliases suspend with audited reason)

## Explicit non-goals / residual

- Stripe Connect card capture (ledger entitlement is live; card rails can layer later)
- Paid scanners / cloud AI agents
- Assuming durable mode works in production before marketplace DDL is applied there

Env: `NORO_MARKETPLACE_PURCHASES_ENABLED=1` (default) enables ledger purchase → download + Data API.
