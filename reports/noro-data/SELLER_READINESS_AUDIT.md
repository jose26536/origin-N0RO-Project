# N0RO Marketplace — Seller Readiness Audit (Production)

**Date:** 2026-10-21 (UTC)  
**Scope:** Seller journey only (register → upload → process → rights → manage). Buyer checkout / Stripe / Contractor Intelligence sales are out of scope (see `MARKETPLACE_E2E_READINESS_AUDIT.md`).  
**Constraint honored:** audit only — no application code changes, no deploy, no feature-flag flips, no purchases, no destructive DB ops, no production data alteration, no real third-party seller data.

**Related:** PR #73 (`cursor/registry-recovery-pipeline-1859`), `MARKETPLACE_E2E_READINESS_AUDIT.md`, `docs/noro-data/MARKETPLACE_PRODUCTION_MIGRATION.md`, marketplace suites under `src/lib/noro-data/marketplace/`.

---

## Production footprint (verified live)

| Item | Value | Evidence |
|---|---|---|
| Fly app | `n0ro` | `fly status -a n0ro` |
| Release | **v92** (complete) | `fly releases -a n0ro` |
| Image | `n0ro:deployment-01M5G31W8611EG4TR03QCS013Q` · digest `sha256:5898a75ee2b5e633…` | `fly status` / `fly image show` |
| Active machine | `80e9e05f1e4518` · region `lhr` · started · health check passing | `fly machines list` |
| Stopped machine | `286542d5f070d8` (older image; no volume) | same |
| Volume | `vol_4qlmo03jmpllnp8r` / name `n0ro_data` · **10GB** · encrypted · attached to `80e9e05f1e4518` | `fly volumes list` |
| Mount | `/dev/vdc` → `/data` (ext4, rw) | `fly ssh` `df` / `mount` |
| `NORO_DATA_ROOT` | `/data` | Live env + `fly.toml` + `Dockerfile` |
| Purchases flag | `NORO_MARKETPLACE_PURCHASES_ENABLED=0` | Live env |
| Marketplace UI | `https://n0ro.fly.dev/data/marketplace` → **HTTP 200** | curl |
| Git commit of image | **NOT VERIFIED** (image tag is Fly deployment id; no `GIT_COMMIT` / label on machine) | env probe |

### Production DB (read-only counts)

Marketplace DDL is **applied**. Tables present:

`NoroDataMarketplaceProfile`, `Dataset`, `Evidence`, `Import`, `Audit`, `PurchaseIntent`, `ScanReport`.

| Table | Count |
|---|---|
| Profile | 1 |
| Dataset | 1 (`REVIEW_REQUIRED`) |
| Import | 1 |
| ScanReport | 4 |
| Audit | 4 (`dataset_created`, `import_scanned`, `owner_accepted_quality`, `product_listing_updated`) |
| Evidence | 0 |
| PurchaseIntent | 0 |

### Production file storage (read-only)

```text
NORO_DATA_ROOT=/data
/data/marketplace/  mode 0700
  acct_07a9ba4bc27d5c4f/mds_b12b565ed00ea084/
    upload_*.xlsx     mode 0600  (~13 KiB)  mtime 2026-10-21 22:36 UTC
    processed_*.v1.csv mode 0600 (~9 KiB)   mtime 2026-10-21 22:36 UTC
```

Volume usage ≈ **480K** of 9.8G. Paths are account/dataset-scoped. File **contents were not read or exposed** in this audit.

Machine last updated `2026-10-21T20:42:49Z`; upload mtimes are later (`22:36`). Files therefore exist on the mounted volume after the machine’s last recorded update window, but a **controlled restart / machine-replacement survival test was not performed**.

---

## Evidence legend

| Tag | Meaning |
|---|---|
| **PROD** | Live probe against `n0ro.fly.dev` or Fly SSH (read-only) |
| **LOCAL** | Unit/persistence tests on this workspace |
| **CODE** | Implementation review (not executed end-to-end in prod) |

---

## Requirement results

### 1. Seller signs in and accesses a professional seller dashboard

| Result | **PASS** (gates + UI) / **NOT VERIFIED** (interactive OAuth) |
|---|---|

**Evidence**

- UI: `/data/marketplace` renders `MarketplaceDashboard` with seller steps (describe → import → pipeline → quality → list/rights) — **CODE** `src/app/data/marketplace/page.tsx`, `MarketplaceDashboard.tsx`.
- Unauth profile: `GET /api/noro-data/marketplace/profile` → **401** `unauthorized` — **PROD**.
- Unauth seller list: `GET /api/noro-data/marketplace/seller/datasets` → **401** “Sign in required.” — **PROD**.
- Page load: `GET /data/marketplace` → **200** — **PROD**.
- Interactive Google/session sign-in + full dashboard walkthrough: **NOT VERIFIED** this audit.

**Blocker:** Complete one signed-in seller smoke before inviting anyone who is not already an operator.

---

### 2. Seller creates a dataset and uploads CSV / XLSX / JSON, or uses API import

| Result | **PASS** (code + local + prod artifact) / **NOT VERIFIED** (signed-in prod upload by auditor) |
|---|---|

**Evidence**

- Create draft requires seller/admin role — **CODE** `createDatasetDraft` in `service.ts`.
- File import validates `csv` \| `json` \| `xlsx`, writes private storage, runs pipeline — **CODE** `importDatasetFile`; **LOCAL** marketplace + persistence tests (CSV/JSON/XLSX).
- API import path with SSRF-safe fetch — **CODE** `api-source.ts`, `importDatasetFromApiSource`; **LOCAL** “imports from a public API JSON source with SSRF protection”.
- Routes: `POST …/seller/datasets`, `POST …/datasets/[id]/import`, `POST …/datasets/[id]/api-source` — **CODE**.
- **PROD artifact:** one dataset + one import + upload `.xlsx` + processed `.csv` under `/data/marketplace/…` and DB status `REVIEW_REQUIRED` with audit `import_scanned` / `owner_accepted_quality`. Demonstrates the live path has been exercised by some authenticated seller previously. This audit did **not** create a new upload (no prod mutation).

---

### 3. Upload validation rejects malformed or unsupported files safely

| Result | **PASS** (local + code) / **NOT VERIFIED** (live malformed upload against prod) |
|---|---|

**Evidence**

- Extension/MIME/size/signature checks; corrupt/truncated XLSX → `unsupported_format`; formula neutralization — **CODE** `file-validation.ts`, `service.ts`; **LOCAL** file-validation + persistence tests (incl. corrupt xlsx mapping from prior PR #73 work).
- Limits: **25 MiB** upload, **250k** rows, **200** columns — **CODE** `storage.ts`.
- Oversized stream aborts and unlinks partial file — **CODE** `writeUploadStream`.
- Live prod rejection of a crafted bad upload: **NOT VERIFIED** (would mutate prod).

---

### 4. Original upload stored durably and privately

| Result | **PASS** (production storage configuration + live files) |
|---|---|

**Evidence**

- Fail-closed if `NORO_DATA_ROOT` unset in production — **CODE** / **LOCAL** readiness test.
- Live: `NORO_DATA_ROOT=/data`, volume `n0ro_data` mounted, originals at `0700` dirs / `0600` files under `/data/marketplace/{accountId}/{datasetId}/` — **PROD**.
- Prisma docs: raw bytes on disk, not in DB rows — **CODE** `prisma-repository.ts`.
- Public static guesses (`/data/marketplace/…`, `/api/…/files/…`) → **404** — **PROD**.
- Controlled restart / replace-machine proof: **NOT VERIFIED** (architecture implies volume persistence; not deliberately tested).

---

### 5. Processing/scanning produces understandable status, validation, quality, actionable errors

| Result | **PASS** (code + local + prod DB/file evidence) |
|---|---|

**Evidence**

- Six-agent pipeline + quality scanner + status reasons — **CODE** `agent-pipeline.ts`, `quality-scanner.ts`, `service.ts`.
- **PROD:** `NoroDataMarketplaceScanReport` count **4**; dataset `REVIEW_REQUIRED`; audit `import_scanned` + `owner_accepted_quality`; processed CSV present beside original upload.
- Owner accept / reprocess — **CODE** + UI “Accept” / “reprocess” — **LOCAL** tests; **PROD** audit shows owner accepted quality once.
- Dashboard surfaces pipeline/quality steps — **CODE** `MarketplaceDashboard.tsx`.

---

### 6. Seller can view own dataset, processing status, and review requirements

| Result | **PASS** (code + unauth denial) / **NOT VERIFIED** (signed-in owner view in browser) |
|---|---|

**Evidence**

- `GET …/seller/datasets` lists by owner only — **CODE** `listDatasetsByOwner`.
- `GET …/datasets/[id]` returns full quality/pipeline/rights/audit only for owner/admin; non-owner unpublished → **403** — **CODE** `handleMarketplaceDatasetGet`; **PROD** unauth GET known id `mds_b12b565ed00ea084` → **403** `forbidden` (does not leak listing).
- Status reasons encode review requirements — **CODE** `statusReasonFor` / rights unresolved notes.

---

### 7. Legal rights / provenance review before publication; automation must not claim ownership

| Result | **PASS** |
|---|---|

**Evidence**

- Rights scanner notes explicitly: *“Automated rights scanning cannot conclusively verify ownership or legal permission.”* Max automated path is `EVIDENCE_REVIEW`; never auto-`APPROVED` — **CODE** `rights-scanner.ts`; **LOCAL** “keeps uncertain rights in UNRESOLVED / manual review”, “keeps unresolved rights from publishing without legal approval”.
- Publish requires quality gate + `legalStatus === "APPROVED"` with defense `gate_integrity_violation` — **CODE** `adminReviewDataset`; **LOCAL** publish-block tests.
- UI copy: “AI cannot decide legal sellability alone…” — **CODE** `MarketplaceDashboard.tsx`.
- **PROD:** dataset remains `REVIEW_REQUIRED` (not published); catalog `returned:0`.

---

### 8. Only authorized reviewers can approve publication

| Result | **PASS** (prod unauth + code/tests) |
|---|---|

**Evidence**

- Admin queue: `GET /api/noro-data/marketplace/admin/queue` → **403** without operator/admin — **PROD**.
- Admin review: `POST …/admin/datasets/[id]/review` → **403** unauthenticated — **PROD**.
- `requireMarketplaceAdmin` = internal operator **or** marketplace `admin` role; self-elevation to admin via profile PUT blocked — **CODE** `authz.ts`, `http.ts`.
- Seller cannot publish themselves — publish is admin review action — **CODE** / **LOCAL**.

---

### 9. Seller can manage dataset, correct errors, replace files, request deletion / takedown

| Result | **FAIL** (deletion/takedown request incomplete) / **PASS** (correct/reprocess/replace) |
|---|---|

**Evidence**

| Capability | Status |
|---|---|
| Re-import / replace file | **PASS** — import again writes new `upload_*` key — **CODE** / **LOCAL** |
| Owner quality reprocess | **PASS** — `ownerRejectQualityReport` + UI — **CODE** |
| Product listing update | **PASS** — **CODE**; **PROD** audit `product_listing_updated` |
| Complaint (buyer/reporter) | **PASS** (code/tests) — does not auto-unpublish |
| Admin takedown / suspend | **PASS** — `takedownDataset` → admin `suspend` — **CODE** / **LOCAL** |
| Seller-requested deletion / file cleanup API | **FAIL** — `abandonDatasetCleanup` exists in `service.ts` but is **not** wired to any HTTP route and **not** present in `MarketplaceDashboard` |
| Seller “request takedown” UX | **FAIL** — no dashboard control; only admin path |

**Blocker:** External sellers need a documented, authenticated way to request deletion/takedown of their private originals and listing.

---

### 10. Dataset records, files, scan results, private metadata isolated between sellers

| Result | **PASS** (local isolation tests + unauth prod) / **NOT VERIFIED** (two signed-in sellers in production) |
|---|---|

**Evidence**

- Ownership: `assertDatasetOwner` rejects non-owners; private download path traversal rejected — **CODE**; **LOCAL** “enforces ownership on private download…”.
- Persistence suite denies cross-owner publish/admin actions — **LOCAL**.
- Storage layout `/marketplace/{accountId}/{datasetId}/` + path segment guards — **CODE** / **PROD** layout.
- Public views omit `storageKey` — **LOCAL**.
- **PROD unauth:** create/import/download/rights → **401**; known unpublished dataset → **403**; static file paths → **404**.
- **Required dual-account IDOR (Seller A vs Seller B) against production with two synthetic sessions:** **NOT VERIFIED** — would require creating/using two authenticated accounts and mutating or reading across IDs; not done (audit no-mutation + no synthetic account provisioning).

**Residual risk:** Isolation is application-level (no Postgres RLS). Operator/`DATABASE_URL` holders can read all rows — expected ops privilege, not customer IDOR.

---

## Security tests summary

| Test | Result | Where |
|---|---|---|
| Unauthenticated seller/profile/create/import/download/rights | **401** | **PROD** |
| Unauthenticated admin queue/review | **403** | **PROD** |
| Unauthenticated GET unpublished dataset by id | **403** (no body leak) | **PROD** |
| Direct URL to stored files | **404** | **PROD** |
| Cross-account private download / path escape | Denied (`forbidden` / `invalid_path`) | **LOCAL** |
| Unauthorized publish (non-admin) | Blocked | **LOCAL** + admin routes **403** **PROD** |
| Malformed / unsupported upload | Rejected with codes | **LOCAL** |
| Two synthetic sellers IDOR on live prod | **NOT VERIFIED** | — |
| Audit logs omit raw dataset rows | Actions are metadata (`dataset_created`, `import_scanned`, …); reason fields are short status text — **CODE** / **PROD** action counts only inspected | **PROD** (counts) + **CODE** |

Synthetic dual-seller accounts were **not** created in production (scope: no prod mutation). Local memory/prisma tests used synthetic `acc_seller` / `acc_other`.

---

## Local test run (this audit)

```text
node --import tsx --test \
  src/lib/noro-data/marketplace/marketplace.test.ts \
  src/lib/noro-data/marketplace/persistence.test.ts \
  src/lib/noro-data/marketplace/readiness.test.ts

# tests 23  # pass 23  # fail 0
```

Includes ownership, publish gates, rights non-auto-approve, XLSX, API import SSRF, persistence across client reinit, production storage fail-closed.

---

## Operational / security / legal blockers

1. **No seller invite / allowlist gate** — any signed-in account can `PUT /profile` with `role:"seller"` and create datasets (`verificationStatus` defaults `UNVERIFIED` and does not block upload). Self-serve seller onboarding is open to all authenticated users who find `/data/marketplace`.
2. **Seller deletion / takedown request not productized** — cleanup helper unwired; no seller UX.
3. **Dual-account production IDOR not proven** with two live sessions.
4. **Signed-in end-to-end seller walkthrough not completed** in this audit (create → upload → status → rights → admin hold).
5. **Controlled volume restart / machine-replacement durability test not run** (config + live files strongly indicate durability; not proof under replacement).
6. **Deployed git SHA not labeled** on the running image (traceability gap for “which commit is live”).
7. Legal: automation correctly refuses ownership certainty; human rights approval still required before any publish (currently **0** published listings — good).

---

## Minimum ordered fixes before inviting an external seller

1. **Invite / allowlist gate** — block self-serve `role:seller` (or require `verificationStatus:VERIFIED` / allowlisted account ids) before dataset create/import.
2. **Signed-in seller E2E on production** with a **synthetic** account: create → CSV/XLSX upload → observe status/quality → attestation → confirm stuck in review (no publish).
3. **Two-seller IDOR battery on production** (synthetic A/B): list, GET by id, download, import, rights, product, delete/cleanup attempts against B’s ids → expect 403/404 only.
4. **Wire seller deletion / takedown request** (HTTP + UI + audit): private file cleanup + listing suspend request; document admin SLA.
5. **Durability drill:** note file checksums → restart or replace machine attached to `n0ro_data` → confirm same keys/hashes still present.
6. **Label releases** with git SHA (image label or `/api/health` build metadata) for auditability.
7. Only then consider widening beyond tightly supervised invitees; publication remains admin/legal-only.

---

## Distinction matrix

| Claim | Status |
|---|---|
| Unit/persistence tests green | **Locally tested** |
| Unauth API hard-deny + volume + DDL + private files present | **Deployed and verified** |
| Full signed-in seller journey on prod | **Unverified** |
| Dual-seller live IDOR | **Unverified** |
| Restart survival drill | **Unverified** (volume config verified) |
| Seller-initiated deletion | **Fail** (not exposed) |
| Rights non-auto-approve + admin-only publish | **Locally tested** + **prod state consistent** (dataset still `REVIEW_REQUIRED`) |

---

## Recommendation

**A. NOT READY — external sellers must not upload data.**

Core storage, DDL, unauthenticated denials, rights disclaimers, and admin publish gates are in good shape on Fly `n0ro` v92, and local seller suites pass. That is **not** enough to invite an external seller: self-serve seller role is open, seller deletion/takedown is unfinished, and the required two-account production isolation test was not executed. Keep marketplace seller use limited to operators/internal testing until the ordered fixes above are done; then re-audit toward a controlled private pilot.
