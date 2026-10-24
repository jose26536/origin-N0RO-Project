# Data Marketplace — implementation plan (from code audit)

## Reuse (do not duplicate)

| Existing | Use for |
|---|---|
| `NoroDataAccount` + `noro_data_sid` session (`account-auth` / `console-session`) | Identity |
| `getStore()` / `shouldUsePrismaStore()` | Persistence mode conventions |
| Prisma `NoroDataMarketplace*` models | Durable metadata repository |
| `NORO_DATA_ROOT` / `.noro-data/` | Private upload blobs (no new S3; not in DB rows) |
| Company Data `livePayments: false` pattern | Purchase stays disabled |
| `apply-noro-data-sql.js` | Migrations must `CREATE "NoroData…"` tables |
| `ProductWorkspace` / `AuthGate` | Dashboard shell |
| Operator key (`requireInternalOperator`) | Admin fallback |

## Vertical slice (this PR)

1. Seller profile + role (`seller` | `buyer` | `admin`)
2. Dataset lifecycle + append-only audit
3. CSV/JSON import (streaming) with MIME/signature/size limits; private storage; cancel/cleanup
4. Trust Scanner: quality score + rights review (deterministic; no paid AI)
5. Publish only when legal APPROVED **and** quality PASS, or WARN with explicit audited `accept_quality_warn`
6. Seller / buyer / admin dashboards + APIs; download gated (`purchase_required`)
7. Purchase endpoint returns `purchase_disabled` (no Stripe)

## Explicit non-goals this slice

- Production deploy / prod migrations / live Stripe
- Paid scanning services
- Full XLSX parser (accepted as upload stub → convert guidance; CSV is production-grade)
- Automatic legal approval from quality score alone

## Safety

- Ownership checks server-side
- Uploads never public before `PUBLISHED`
- No raw PII fixtures in git
- Rights `REVIEW_REQUIRED` when uncertain; high-risk → `BLOCKED`
