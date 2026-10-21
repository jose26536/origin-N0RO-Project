# NORO national registry — recovery engineering report

**Date:** 2026-10-21  
**Branch:** `cursor/registry-recovery-pipeline-1859`  
**Scope:** Read-only investigation + local import tooling. **No production deploy, no paid provisioning, no purchase enablement.**

---

## 1. Where the historical 8.1M corpus can actually be recovered

### Verdict

The **8,127,107** figure is a **measured prior scratch-DB result** (2026-10-17, commit `d0565b7`), not a dump currently mounted on this VM or on production Fly Postgres. It is **re-acquirable from public sources** (NY + FL + SEC) once Florida’s quarterly file is obtained again. It is **not** present as a ready-made database dump in accessible storage today.

### Evidence table

| Source | Exact path / location | Size | Last modified | Record count | Integrity |
|---|---|---:|---|---:|---|
| Local scratch DB `noro_registry_test` | `postgresql://…@127.0.0.1:5432/noro_registry_test` | **4,893 MB** | 2026-10-21 | **4,310,431** (NY 4,302,406 + SEC 8,025) | **Verified** this session; FL absent |
| NY Open NY CSV (this session) | `/tmp/registry-rebuild/ny-active-corporations.csv` | 858,172,824 B | 2026-10-21 20:31 | 4,302,406 data rows (+ header) | SHA-256 `ee93b323…` (file); import sha `88905360…`; 0 parse errors |
| SEC company_tickers.json (this session) | `/tmp/registry-rebuild/company_tickers.json` | 798,108 B | 2026-10-21 20:08 | 8,025 CIKs | SHA-256 `2fa1116a…` |
| FL extract dir (this session) | `/tmp/registry-rebuild/fl/` | empty (logs only) | 2026-10-21 | **0** | **Missing** — SFTP login denied |
| Prior full US scratch (historical) | Prior agent scratch Postgres (not mounted here); documented in git `d0565b7` → `docs/noro-data/US_STATE_IMPORT_RUN.md` | DB **9,605 MB** | 2026-10-17 | **8,127,107** (NY 4,300,379 + FL active 3,818,699 + SEC 8,029) | **Documented historical**; sources re-downloadable; DB dump **not found** on this VM |
| Prior FL ZIP (historical checksum) | `sftp://sftp.floridados.gov/doc/Quarterly/Cor/cordata.zip` | 1,793,034,019 B (hist.) | ~2026-10 | 12,987,601 all-status lines; **3,818,699** active | ZIP SHA-256 `f85264b1…` (historical); **file not present** now |
| Prior NY CSV (historical) | Open NY `n9v6-gdp6` | 857,803,306 B (hist.) | 2026-10-17 | 4,300,379 | SHA-256 `c734fb24…` (historical); superseded by fresh CSV above |
| Fly volume `n0ro_data` | App `n0ro`, vol `vol_4qlmo03jmpllnp8r`, `/data`, **10 GB**, region `lhr` | 10 GB provisioned | ~1 month old | N/A | **Not modified**; SSH probe timed out this session; prior audit: no registry dump / no `NoroRegistryCompany` |
| Production app Postgres | Fly `n0ro` primary DB | ~91 MB (prior audit) | live | **0** registry rows; tables absent | **Intact** product DB — do not migrate registry into it without plan |
| Gitignored local scripts | `scripts/registry/*` (present on disk, gitignored) | — | 2026-10-21 | — | Working copies; superseded by committed `tools/noro-registry/` |
| `.registry-scratch-backup/`, `.noro-registry-private/` | gitignore paths | — | — | — | **Absent** on this VM |
| Agent artifact stores | `/cursor/stores/*`, `/opt/cursor/artifacts` | — | — | — | **No** cordata/registry dump found |

**Do not claim 8.1M is recovered until FL active rows are re-imported and counted.**

---

## 2. Florida dataset — restore status and what is required

| Item | Finding |
|---|---|
| Official access | FL DOS public Data Downloads: https://dos.fl.gov/sunbiz/other-services/data-downloads/quarterly-data/ |
| Method | Browser Data Access Portal **or** SFTP to `sftp.floridados.gov` → `doc/quarterly/cor/cordata.zip` |
| Credentials | Username `Public` with password published on the FL DOS quarterly-data page (**not invented**; do not spray alternatives) |
| This environment | **One** OpenSSH attempt with published Public credentials → `Permission denied (publickey,password)`. Curl SFTP failed host-key/SSL before auth. **No further retries.** |
| Local dump | **None** recoverable on this VM or Fly volume (from available evidence) |
| Historical active count | **3,818,699** status=`A` (not the 12.9M all-status line count, not ZIP GB size) |
| Commercial | Licence `us-fl-sunbiz-informational` — informational/as-is; **REVIEW_REQUIRED** before public commercial API exposure |

### Exact intervention needed from you

1. Log into the FL DOS Data Access Portal (browser) with the public credentials shown on their page, download `cordata.zip`, and either:
   - upload/place it where this agent can read it (e.g. provide a path / attach), **or**
   - confirm SFTP password/host still match the published page (password may have rotated).
2. Confirm counsel/commercial clearance before exposing FL rows via paid Company Data search.

Importer already supports `--source=fl --dir=… --active-only --resume` once files exist.

---

## 3. Exact blockers preventing national search in production

Request path today:

1. UI / client → `GET /api/v1/company-data/companies?q=…` (Bearer API key)
2. `handleCompanyDataSearch` (`src/lib/noro-data/company-data/http.ts`)
3. `registryOr503` → `assertLoopbackRegistryUrl(process.env.NORO_REGISTRY_DATABASE_URL)`
4. `createPrismaRegistryRepository` → SQL on `"NoroRegistryCompany"`

| Blocker | Why it blocks search |
|---|---|
| **`NORO_REGISTRY_DATABASE_URL` unset / non-loopback in prod** | Gate returns **503** `registry_unavailable` — remote hosts rejected by design (`registry-url.ts`) |
| **`NoroRegistryCompany` absent on prod Postgres** | Registry schema is scratch-oriented; prod DB ~91 MB with no Registry tables (prior verified query) |
| **Capacity** | Full US registry historically **~9.6 GB**; Fly volume **10 GB** — insufficient for DB + WAL + indexes + headroom |
| **FL incomplete** | Cannot honestly ship “national 8.1M” without FL active subset |
| **Rights / purchases** | Purchases + live checkout remain **disabled**; FL commercial redistribution not cleared |
| **Product catalog confusion** | Public datasets endpoint exposes **13,385** contractor product — **not** the national registry |

Loopback-only architecture is intentional egress control, not an accidental misconfig.

---

## 4. Cheapest viable architecture + full monthly cost estimate

**Nothing provisioned. Estimates use published Fly pricing (fly.io/docs/about/pricing, 2026-10-21 scrape).**

| Component | Published rate |
|---|---|
| Fly Volumes | **$0.15 / GB / month** |
| Volume snapshots | **$0.08 / GB / month** (stored data) |
| Managed Postgres | **~$38 / mo Basic** → **$1,922 / mo Performance**; storage **$0.28 / GB / month** |
| Example “small web + Managed Postgres” | **~$44 / month** (Fly marketing example) |
| Egress | **$0.02 / GB** NA/EU (after free tier) |

### Options (evaluate only)

| Option | Approach | Preserves loopback? | Est. monthly cost (registry-related) | Notes |
|---|---|---|---|---|
| **A — Recover on app volume (cheapest if approved)** | Resize `n0ro_data` to **40–80 GB**; run Postgres sidecar/local on same Machine; keep `127.0.0.1` DSN | **Yes** | Volume 80 GB ≈ **$12**; snapshots ~40 GB ≈ **$3**; may need RAM bump shared-cpu-2x→4 GB ≈ **+$15–25** vs tiny VM. **All-in incremental ~$15–40/mo; app+registry typically ~$40–90/mo** depending on current Machine | Tight ops; import needs free space; noisy-neighbor risk |
| **B — Private Fly Managed Postgres** | MPG Basic + ≥40 GB storage; Flycast/private IPv6; TLS; connection limits; **reviewed** change to allow `.internal` / private hosts in URL gate | No (requires reviewed policy change) | Compute **~$38** + storage 40×$0.28 ≈ **$11** + backup overhead **~$5–15** + existing app **~$15–35** → **~$70–100/mo** | Cleaner isolation; safer capacity |
| **C — Private network to external PG** | Same as B with third-party PG (e.g. Supabase dedicated) | No | Usually **higher** than B at this size | Only if you already pay for it |
| **D — Resumable import** | Already implemented: checkpoints + `ON CONFLICT (jurisdiction, companyNumber)` | N/A | **$0** tooling | Required for any of A–C |

**The prior “$6–$12/mo storage” figure is storage-only for a 40–80 GB volume — not the confirmed total infrastructure cost.** Realistic cheapest **full** bill for searchable national registry is on the order of **~$40–100/month**, not $6–12.

**Recommendation when you approve spend:**  
1) Prefer **A** if you want minimal architecture change and accept ops risk; size volume to **≥80 GB** before import.  
2) Prefer **B** if you want isolation and cleaner backups — budget **~$70–100/mo** and approve URL-gate migration.

---

## 5. Import scripts and automated tests implemented

Committed under `tools/noro-registry/` (not gitignored):

| Artifact | Role |
|---|---|
| `import-us-state.mjs` | NY/FL resumable batch import, disk check, checkpoints, error samples |
| `import-us-sec-tickers.mjs` | SEC CIK upsert |
| `lib/upsert.mjs` | Idempotent upsert on `(jurisdiction, companyNumber)` |
| `lib/checkpoint.mjs` | SHA-matched resume |
| `lib/disk-space.mjs` | Preflight free-space gate |
| `lib/map-{ny,fl,sec}.mjs` | Provenance-preserving mappers; FL active-only filter |
| `fixtures/*` | Tiny NY/FL/SEC fixtures |
| `import-idempotency.test.mjs` | **7/7 passed** this session (mappers, disk gate, double-upsert, CLI `--resume`) |

```bash
npm run test:noro-registry-import
# or
REGISTRY_DATABASE_URL=… node --test tools/noro-registry/import-idempotency.test.mjs
```

**Local corpus status:** NY+SEC only (**4,310,431**). **Not** a successful national import.

---

## 6. Migration steps, rollback, estimated execution time

### Preconditions (your approval)

1. Architecture choice (A or B) + spend approval  
2. FL `cordata.zip` available  
3. FL commercial-use decision (private search vs public paid)  
4. Explicit authorisation to change prod secrets / URL policy if B  

### Steps (after approval — **not executed**)

| Step | Action | Est. duration |
|---|---|---|
| 0 | Snapshot current prod Machine + DB; confirm purchases stay `0` | 15–30 min |
| 1 | Provision storage (volume resize **or** MPG) — no truncate of existing product tables | 15–60 min |
| 2 | Apply registry migrations **only** to registry DSN (never wipe marketplace tables) | 5–15 min |
| 3 | Set `NORO_REGISTRY_DATABASE_URL` (loopback for A; reviewed private host for B) | 5 min |
| 4 | Import SEC (~1 min) → NY (~5–10 min) → FL active (~10–20 min) with `--resume` | **~20–45 min** CPU-bound; wall longer if I/O constrained |
| 5 | `ANALYZE`; smoke search + pagination + provenance fields | 15–30 min |
| 6 | Keep landing metrics on **verified production search counts** until smoke green | — |
| 7 | Do **not** enable purchases / live checkout in this migration | — |

**Total execution window (once approved + FL file in hand):** roughly **1–3 hours** engineering time, mostly import + verify.

### Rollback

1. Unset `NORO_REGISTRY_DATABASE_URL` → Company Data search returns 503 (safe degrade; catalog/datasets still work).  
2. Detach/stop registry Postgres sidecar or MPG attachment; **do not** drop product schemas.  
3. Revert URL-gate PR if B was used.  
4. Landing page already uses owned-corpus + contractor figures — no marketing rollback required if never published 8.1M.

---

## 7. Precise approval / access needed from you

1. **Spend + architecture:** approve Option A (volume ≥80 GB + possible RAM) **or** Option B (MPG ~$70–100/mo all-in class), with explicit dollar ceiling.  
2. **Florida file:** provide `cordata.zip` (or working SFTP confirmation) via portal download.  
3. **Legal:** confirm whether FL (and full registry) may be exposed on Company Data search / any paid surface, or private/internal only.  
4. **URL policy (if B):** approve reviewed change to `assertLoopbackRegistryUrl` for Fly private hosts + TLS/auth limits.  
5. **Import go-ahead:** authorise production registry import job after 1–4.  
6. **Do not merge** unrelated PRs (#70 etc.) as part of this work unless you say so.

---

## 8. Confirmation — production untouched this mission

| Check | Status |
|---|---|
| Production deploy | **Not performed** |
| Fly volume resize / paid infra | **Not performed** |
| Prod DB truncate/delete/migrate | **Not performed** |
| `NORO_MARKETPLACE_PURCHASES_ENABLED` | Left disabled (not changed) |
| Company Data live payments | Left disabled |
| Loopback registry architecture in prod | **Unchanged** |
| Landing 8.1M / 12M+ claims | **Not published** as live inventory |
| Local work only | Scratch DB + `tools/noro-registry` + this report |

---

## Metric vocabulary (for future public claims)

Only update marketing/landing when independently verified in **production search**:

| Metric | Meaning |
|---|---|
| Total source records | Raw file lines (e.g. FL 12.9M all-status) |
| Successfully imported | Upserted into registry DB |
| Active companies | Status/filter active |
| Deduplicated companies | Distinct business key (here: jurisdiction+number; cross-state not merged) |
| Searchable in production | Returned by live Company Data API |
| Usable contact information | Separate contact product — not implied by entity rows |
| Cleared for commercial use | Licence + counsel gate |

Until then, keep verified production figures (owned corpus + contractor catalog) only.
