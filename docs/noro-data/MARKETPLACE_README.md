# N0RO Data Marketplace (vertical slice)

Authenticated seller / buyer / admin marketplace with CSV/JSON import, Trust Scanner (quality + rights), review gates, and **purchase disabled**.

**UI:** `/data/marketplace`  
**API base:** `/api/noro-data/marketplace`  
**Runtime store:** in-memory repository (tests + local); Prisma models/migration are prepared but **not applied to production** in this PR.

## Local setup

```bash
# from repo root
npm install
npx tsx --test src/lib/noro-data/marketplace/marketplace.test.ts
```

Optional UI: start the Next app, sign in via existing N0RO Data session (`noro_data_sid`), open `/data/marketplace`.

Env used by this slice:

| Variable | Purpose |
|---|---|
| `NORO_DATA_ROOT` | Private upload root (default `.noro-data/`); marketplace files under `marketplace/{accountId}/{datasetId}/` |
| `NODE_TEST_CONTEXT` | Set by the test runner; used only in tests |

No Stripe keys, paid scanners, or cloud AI are required.

## Roles

| Role | Capabilities |
|---|---|
| `seller` | Profile, create datasets, import files, rights attestation, evidence upload, view own inventory |
| `buyer` | Browse `PUBLISHED` catalog, purchase intent (always returns `purchase_disabled`) |
| `admin` | Review queue, approve/reject/request evidence, publish/suspend/unpublish, audit trail |

Authorization is enforced server-side (ownership + admin checks). Hiding UI is never sufficient.

## Dataset lifecycle

`UPLOADED` → `SCANNING` → `REVIEW_REQUIRED` | `BLOCKED` → `APPROVED` → `PUBLISHED` | `SUSPENDED`

- **qualityStatus** and **legalStatus** are separate fields.
- Uncertain rights → `REVIEW_REQUIRED` (never auto-approved).
- High-risk / prohibited → `BLOCKED`.
- Publish requires dataset `APPROVED`, legal `APPROVED`, and quality `PASS` or `WARN` (WARN only after human review; `FAIL` never publishes).
- Quality score alone never approves rights.

## Import

- Formats: **CSV** and **JSON** (production-grade parse + scan). **XLSX** rejected with `xlsx_convert_required` (convert to CSV).
- Limits: size, MIME/extension, file signature, row/column caps, formula neutralization on CSV cells.
- Streaming parse for CSV; private storage; rows never exposed publicly before `PUBLISHED`.
- Failed imports mark the import `FAILED` and delete the upload blob.

## Trust Scanner

**Quality:** schema/column profiling, missing/duplicates/malformed, email/phone/domain *syntax* checks (not deliverability), freshness, sensitive-field flags, deterministic score + redacted samples.

**Rights:** seller attestation (source, ownership, collection, licence, dates, resale flags, personal-data flag), evidence uploads, automated hints vs claims vs unresolved questions. Does **not** claim AI can verify ownership.

## API

All routes require an authenticated N0RO Data session unless noted.

### Profile

- `GET /api/noro-data/marketplace/profile`
- `PUT /api/noro-data/marketplace/profile` — body: `role`, `displayName`, `organization`, `country`, `businessContact`, `website?`, `businessType`

### Seller

- `GET /api/noro-data/marketplace/seller/datasets`
- `POST /api/noro-data/marketplace/seller/datasets` — create draft (`title`, `description`, `proposedPriceCents`)
- `GET /api/noro-data/marketplace/datasets/{id}` — owner or admin
- `POST /api/noro-data/marketplace/datasets/{id}/import` — `multipart/form-data` file
- `PUT /api/noro-data/marketplace/datasets/{id}/rights` — rights attestation JSON
- `POST /api/noro-data/marketplace/datasets/{id}/evidence` — evidence file + label

### Buyer / catalog

- `GET /api/noro-data/marketplace/catalog` — public listings for `PUBLISHED` only (redacted preview metadata)
- `POST /api/noro-data/marketplace/datasets/{id}/purchase` — always `403` / `purchase_disabled` in this slice

### Admin

- `GET /api/noro-data/marketplace/admin/queue` — review queue
- `POST /api/noro-data/marketplace/admin/datasets/{id}/review` — body: `{ action, reason }` where `action` is `approve` | `reject` | `request_evidence` | `publish` | `suspend` | `unpublish`

## Schema

Migration: `prisma/migrations/20261019233000_noro_data_marketplace/`  
Tables: `NoroDataMarketplaceProfile`, `Dataset`, `Import`, `ScanReport`, `Evidence`, `Audit`, `PurchaseIntent`.

**Do not apply to production** until an explicit ops decision. Boot SQL applicator will pick up `NoroData*` DDL when/if that migration is run in an approved environment.

## Tests

```bash
npx tsx --test src/lib/noro-data/marketplace/marketplace.test.ts
```

Coverage: decision gates, file validation / formula neutralization, quality + rights scanners, ownership forbid, import scan, publish gate, purchase disabled.

## Explicit non-goals (this PR)

- Production deploy / prod migrations / infrastructure changes
- Live Stripe / real checkout
- Paid third-party scanners or cloud AI
- Durable Prisma repository wired as default runtime (memory is default)
- Full native XLSX parsing
