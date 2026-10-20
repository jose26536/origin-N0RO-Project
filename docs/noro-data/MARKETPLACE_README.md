# N0RO Data Marketplace (vertical slice)

Authenticated seller / buyer / admin marketplace with CSV/JSON import, Trust Scanner (quality + rights), review gates, and **purchase disabled**.

**UI:** `/data/marketplace`  
**API base:** `/api/noro-data/marketplace`  
**Runtime store:** in-memory repository (tests + local); Prisma models/migration are prepared but **not applied to production** in this PR.

## Local setup

```bash
npm install
npx tsx --test src/lib/noro-data/marketplace/marketplace.test.ts
```

Optional UI: start the Next app, sign in via existing N0RO Data session (`noro_data_sid`), open `/data/marketplace`.

| Variable | Purpose |
|---|---|
| `NORO_DATA_ROOT` | Private upload root (default `.noro-data/`); marketplace files under `marketplace/{accountId}/{datasetId}/` |

No Stripe keys, paid scanners, or cloud AI are required.

## Roles

| Role | Capabilities |
|---|---|
| `seller` | Profile, create datasets, import files, rights attestation, evidence upload, view own inventory |
| `buyer` | Browse `PUBLISHED` catalog; purchase/download always gated (`purchase_disabled` / `purchase_required`) |
| `admin` | Review queue; approve rights; **accept_quality_warn**; publish/suspend/unpublish; audit trail |

Authorization is enforced server-side (ownership + admin checks). Hiding UI is never sufficient. Admin self-signup is blocked.

## Dataset lifecycle

`UPLOADED` → `SCANNING` → `REVIEW_REQUIRED` | `BLOCKED` → `APPROVED` → `PUBLISHED` | `SUSPENDED`

- **qualityStatus** and **legalStatus** are separate fields.
- Uncertain rights → `REVIEW_REQUIRED` (never auto-approved by scanners).
- High-risk / prohibited → `BLOCKED`.
- Quality **WARN** requires an explicit audited `accept_quality_warn` decision (reason ≥ 8 chars). Legal `approve` does **not** accept a WARN.
- Publish requires dataset `APPROVED`, legal `APPROVED`, and quality `PASS` **or** (`WARN` + `qualityWarnAccepted`).
- Quality `FAIL` never publishes.
- Quality score alone never approves rights.
- Re-import clears any prior WARN acceptance.

## Import

- Formats: **CSV** and **JSON**. **XLSX** rejected with `xlsx_convert_required`.
- Limits: size (25MB), MIME/extension, file signature, row/column caps, formula neutralization.
- Streaming parse for CSV; private storage; rows never exposed publicly before `PUBLISHED`.
- Failed imports mark the import `FAILED`, delete the upload blob, and set a safe `statusReason`.
- Cancel: `POST .../import/{importId}/cancel` for non-succeeded imports.

## Trust Scanner

**Quality:** schema/column profiling, missing/duplicates/malformed, email/phone/domain *syntax* checks (not deliverability), freshness, sensitive-field flags, deterministic score + redacted samples.

**Rights:** seller attestation, evidence uploads, automated hints vs claims vs unresolved questions. Does **not** claim AI can verify ownership. Admin `approve` records human rights approval only.

## API

### Profile
- `GET/PUT /api/noro-data/marketplace/profile`

### Seller
- `GET/POST /api/noro-data/marketplace/seller/datasets`
- `GET /api/noro-data/marketplace/datasets/{id}`
- `POST /api/noro-data/marketplace/datasets/{id}/import`
- `POST /api/noro-data/marketplace/datasets/{id}/import/{importId}/cancel`
- `PUT /api/noro-data/marketplace/datasets/{id}/rights`
- `POST /api/noro-data/marketplace/datasets/{id}/evidence`

### Buyer / catalog
- `GET /api/noro-data/marketplace/catalog` — `PUBLISHED` only (redacted preview)
- `POST /api/noro-data/marketplace/datasets/{id}/purchase` — always `403 purchase_disabled`
- `POST /api/noro-data/marketplace/datasets/{id}/download` — always `403 purchase_required` while payments disabled

### Admin
- `GET /api/noro-data/marketplace/admin/queue`
- `POST /api/noro-data/marketplace/admin/datasets/{id}/review`
  Body: `{ action, reason }` where `action` is
  `approve` | `accept_quality_warn` | `reject` | `request_evidence` | `publish` | `suspend` | `unpublish`.
  `reason` is required (≥ 8 characters) and written to the append-only audit trail.

## Schema

Migration: `prisma/migrations/20261019233000_noro_data_marketplace/`  
Includes `qualityWarnAccepted*` and `statusReason` on datasets.

**Do not apply to production** until an explicit ops decision.

## Tests

```bash
npx tsx --test src/lib/noro-data/marketplace/marketplace.test.ts
```

Coverage: decision gates (WARN/FAIL/unresolved rights), explicit WARN override, file validation, scanners, ownership, import, publish gate, purchase/download disabled, audit actions.

## Explicit non-goals (this PR)

- Production deploy / prod migrations / infrastructure changes
- Live Stripe / real checkout
- Paid third-party scanners or cloud AI
- Durable Prisma repository as default runtime (memory is default)
- Full native XLSX parsing
