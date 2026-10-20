# N0RO Data Marketplace (vertical slice)

Authenticated seller / buyer / admin marketplace with CSV/JSON import, Trust Scanner (quality + rights), review gates, and **purchase disabled**.

**UI:** `/data/marketplace`
**API base:** `/api/noro-data/marketplace`

## Persistence

| Layer | Store |
|---|---|
| Profiles, datasets, imports metadata, scan reports, rights reports, evidence metadata, WARN acceptance, publication status, audits, purchase intents | **Prisma** `NoroDataMarketplace*` tables when `shouldUsePrismaMarketplace()` is true |
| Raw upload / evidence **bytes** | Private disk under `$NORO_DATA_ROOT/marketplace/{accountId}/{datasetId}/` (never bulk-loaded into DB rows) |
| Fallback | In-memory repository when `NORO_MARKETPLACE_STORE=memory` or no Prisma store (unit tests) |

**Lost on restart (memory mode only):** all marketplace metadata Maps.
**Survives restart (Prisma mode):** all metadata above. File blobs survive if `NORO_DATA_ROOT` is durable storage.

Env:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | App Prisma URL (required for durable mode in app runtime) |
| `NORO_MARKETPLACE_STORE` | `memory` \| `prisma` (optional override) |
| `NORO_DATA_ROOT` | Private file root (default `.noro-data`) |
| `NORO_MARKETPLACE_TEST_DATABASE_URL` | Loopback Postgres URL for persistence tests (name must include `marketplace`) |

Migration: `prisma/migrations/20261019233000_noro_data_marketplace/` — additive `NoroData*` DDL for `apply-noro-data-sql.js`.
**Do not apply to production** until an explicit ops decision. This PR does not deploy or run prod migrations.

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
| `seller` | Profile, create datasets, import files, rights attestation, evidence upload, view own inventory |
| `buyer` | Browse `PUBLISHED` catalog; purchase/download always gated (`purchase_disabled` / `purchase_required`) |
| `admin` | Review queue; approve rights; **accept_quality_warn**; publish/suspend/unpublish; audit trail |

Authorization is enforced server-side. Admin self-signup is blocked.

## Dataset lifecycle / gates

`UPLOADED` → `SCANNING` → `REVIEW_REQUIRED` | `BLOCKED` → `APPROVED` → `PUBLISHED` | `SUSPENDED`

- **qualityStatus** and **legalStatus** stay separate.
- Quality **FAIL** never publishes.
- Quality **WARN** requires explicit audited `accept_quality_warn` (reason ≥ 8 chars). Legal `approve` does **not** accept WARN and does **not** invent confirmed redistribution rights by itself (human decision is recorded as APPROVED legal status only after reviewer action).
- Unresolved rights remain unpublished.
- Re-import clears WARN acceptance and re-scans.
- Every admin action requires a reason and appends an audit row.

## Import

- **CSV** and **JSON**: supported (streaming CSV, size/row/column limits, signature checks, formula neutralization, tenant-isolated private storage, cancel/cleanup).
- **XLSX**: **not supported** in this stack — no `xlsx`/`exceljs`/`sheetjs` dependency is installed. Uploads return `xlsx_convert_required` (convert to CSV). Do not claim XLSX parsing works.

## Trust Scanner

**Quality:** deterministic score, redacted samples, syntactic email/phone/domain checks (not deliverability).
**Rights:** seller claims vs automated hints vs unresolved questions; human approval required.

## API (summary)

- Profile: `GET/PUT /api/noro-data/marketplace/profile`
- Seller: `GET/POST .../seller/datasets`, `GET .../datasets/{id}`, `POST .../import`, `POST .../import/{importId}/cancel`, `PUT .../rights`, `POST .../evidence`
- Catalog: `GET .../catalog`
- Buyer gates: `POST .../purchase` → `purchase_disabled`; `POST .../download` → `purchase_required`
- Admin: `GET .../admin/queue`, `POST .../admin/datasets/{id}/review` with `{ action, reason }`

## Explicit non-goals / not production-ready

- Production deploy / prod migrations / infrastructure changes
- Live Stripe / completed purchases
- Paid scanners / cloud AI
- Native XLSX parsing
- Assuming durable mode works in production before marketplace DDL is applied there
