# US state-registry import run (non-production)

> **Archival copy** restored from git commit `d0565b7` (2026-10-17) for recovery evidence.
> This documents a prior scratch-DB measurement of **8,127,107** US rows. It is **not** a claim that production currently holds this corpus. See `REGISTRY_RECOVERY_ENGINEERING.md`.

**Date:** 2026-10-17  
**Branch:** `cursor/registry-uk-us-7d36`  
**Flag:** `NORO_VERIFY_UK_REGISTRY` unset (OFF)  
**Target DB:** scratch Postgres `noro_registry_test` (loopback) — not Supabase

## Terms check (before import)

| Source | Terms finding | Decision |
|---|---|---|
| **NY Open NY** — Active Corporations (`n9v6-gdp6`) | OPEN-NY ToU allows lawful commercial reuse without attribution/share-alike/pre-approval. Dataset overview: **not for legal reliance** (loans/litigation/incorporation); active-only monthly extract. | **Import** with restrictions recorded on each row |
| **FL Sunbiz** quarterly `cordata.zip` | Official FL DOS: free downloads **for informational purposes**, as-is. No explicit commercial ban on the state download page. | **Import** with “informational / as-is / not a certificate of status” on each row |
| Paid SOS / scrape-only states | Require purchase or violate anti-mining rules | **Skipped** (ask before any purchase) |

## Source files (real downloads)

| Source | URL / path | Checksum | Source-file count |
|---|---|---|---|
| NY CSV | https://data.ny.gov/api/views/n9v6-gdp6/rows.csv?accessType=DOWNLOAD | SHA-256 `c734fb2400fa7751443e9f11b361033c4bb8cb06bc7f7032d0f94e795a20fe18` · 857 803 306 bytes | **4 300 379** rows / unique DOS IDs |
| FL ZIP | `sftp://sftp.floridados.gov/doc/Quarterly/Cor/cordata.zip` (user `Public`) | SHA-256 `f85264b1443a7f60c8a95ec69bebc9407cc87367fe5acef59a17b58068d5bee9` · 1 793 034 019 bytes | **12 987 601** fixed-width records (all statuses) · **3 818 699** status=A |
| FL layout | https://dos.sunbiz.org/data-definitions/cor.html | Record length 1440 | Copied to `scripts/registry/fl-corporate-layout.json` |
| SEC (prior) | https://www.sec.gov/files/company_tickers.json | SHA-256 `bbffa40…d32df` | 10 443 tickers → 8 029 CIKs |

## Importer

`scripts/registry/import-us-state.mjs`

```bash
export REGISTRY_DATABASE_URL='postgresql://…scratch…'
unset NORO_VERIFY_UK_REGISTRY

node scripts/registry/import-us-state.mjs \
  --source=ny --file=/path/active-corporations.csv \
  --snapshot-date=2026-10-01 --retrieved-at=2026-10-17

node scripts/registry/import-us-state.mjs \
  --source=fl --dir=/path/cordata-extract --active-only \
  --snapshot-date=2026-10-07 --retrieved-at=2026-10-17
```

Provenance per row (`facts` + columns): `sourceCode`, `sourceRecordId`, `snapshotDate` (dataset date), `retrievedAt`, `usageRestrictions`, `licenceId`, `source` label, `sourceUrl`.

## Import results (measured)

| Step | Imported | Runtime | Notes |
|---|---|---|---|
| SEC tickers | **8 029** | 0.34 s | Deduped share classes |
| NY Open Data | **4 300 379** | **271 s** (~15.9k rows/s) | 0 parse errors |
| FL Sunbiz active | **3 818 699** | **363 s** (~10.5k rows/s) | Skipped 9 168 901 inactive; 1 parse anomaly |
| **US total** | **8 127 107** | — | Distinct `(jurisdiction, companyNumber)` |

**Additional US beyond SEC:** **8 119 078** (≥ 1 000 000 target **met**).

### Deduping

- Within each source: unique on `(jurisdiction, companyNumber)` / `(sourceCode, sourceRecordId)`.
- Across NY vs FL vs SEC: **no shared national ID**; FEI present on many FL rows but not in SEC tickers or NY open extract → ID-level cross-source merge not possible.
- Illustrative name overlap (not collapsed): NY∩FL normalised names ≈ 222 897; SEC∩NY ≈ 1 726. Rows kept separate by jurisdiction.

### Database size (after indexes)

| Item | Size |
|---|---|
| `NoroRegistryCompany` total | **9 597 MB** (heap 7 428 MB + indexes 2 168 MB) |
| Database | **9 605 MB** |
| Source files on disk | NY CSV 819 MB · FL ZIP 1.7 GB · FL extract ~18 GB |

### Search performance (scratch, after `ANALYZE`)

| Query | Execution time |
|---|---|
| NY DOS ID `4424185` | ~2.5 ms |
| FL doc `L18000051194` | ~0.25 ms |
| SEC CIK `0000320193` | ~0.3 ms |
| Fuzzy name `GRACE SEAFOOD` | ~70 ms |

### Idempotency

Re-import of first 10 000 NY rows completed with no row-count inflation (still 4 300 379 NY).

## Product behaviour

- Snapshot labels only (`SNAPSHOT` / `STORED_RECORD`).
- Registry SQL still gated by `NORO_VERIFY_UK_REGISTRY=1` (**OFF**).
- No production migration / Supabase change.
