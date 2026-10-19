# NORO registry data sources (UK + USA)

Prepared for commercial SaaS use assessment. **Verified facts** vs **assumptions** are separated.  
No paid purchase accepted. Flags stay OFF (`NORO_VERIFY_UK_REGISTRY` unset). No production import.

## Selected sources (phase 1)

### 1. UK — Companies House Free Company Data Product (bulk)

| Field | Detail |
|---|---|
| Source | Companies House Free Company Data Product |
| Geography | United Kingdom (live companies on the public register) |
| Approx. records | ~5M live companies in the monthly snapshot (exact count varies by month). NORO’s earlier conservative subset was ~3.96M after privacy filters. |
| Fields | Company name, number, status, type, incorporation date, registered office address, SIC, previous names (up to 10), accounts/returns dates, URI |
| Licence / terms | Public-register information: Companies House states it **imposes no rules on how public-register information is used**; users must still comply with data-protection and other law. Guidance notes / website prose are typically under **OGL v3.0** (attribution). Personal data of officers is **not** in this basic company file. |
| Cost | **Free** |
| Download / limits | https://download.companieshouse.gov.uk/en_output.html — one ZIP (~494 MB for 2026-10-01) or 7 parts (~50–70 MB each). Monthly refresh within 5 working days of month-end. |
| Update frequency | Monthly snapshot (compiled to previous month-end) |
| Attribution | Credit Companies House when using guidance/statistical material; include public-register attribution in product copy (already in `REGISTRY_ATTRIBUTION`). |
| Restrictions | Snapshot is **not** a live check. Dissolved companies absent. Address display / officer data need separate legal review. CH **API** terms not verified for bulk re-serve — we use the **free bulk product**, not the paid API feed. |
| Status | **Approved for engineering integration behind flag OFF.** Legal checklist items beyond attribution remain open. |

**Provenance (this environment, 2026-10-17):**  
- One-file ZIP (HEAD only, full download deferred): `Content-Length: 493990184`, `Last-Modified: Wed, 07 Oct 2026 08:10:36 GMT`, ETag `908d1000ae88a7ab3d6f9109ce4f425f-59`.  
- Part1 ZIP downloaded and processed:  
  https://download.companieshouse.gov.uk/BasicCompanyData-2026-10-01-part1_7.zip  
  SHA-256 `7249da9c557f3d381b7b86f6f3284fd33fe84441e957a86df7612c2ca3286d89` (~70 MB) → CSV **849 999** rows, SHA-256 `01ea8b90b4bdd40f40173b8db97c950f6532ddb7b06916ce90b9c21110ae0493`.

### 2. USA — SEC EDGAR company tickers (CIK ↔ ticker ↔ name)

| Field | Detail |
|---|---|
| Source | SEC `company_tickers.json` |
| Geography | US (and foreign) **SEC EDGAR filers** with ticker associations used by EDGAR search — **not** all US legal entities |
| Approx. records | **10 443** ticker entries → **8 029** unique CIKs after share-class dedupe (fetched 2026-10-17) |
| Fields | `cik_str`, `ticker`, `title` (EDGAR conformed name); importer stores primary ticker + `tickers[]` |
| Licence / terms | SEC FAQ: government-created content on sec.gov and **EDGAR public filing content are free to access and reuse**. Rate limit: **10 req/s**; identifying User-Agent required. Third-party copyrighted material *inside* filings may still be protected — we store **metadata only** (CIK/ticker/name), not filing bodies. |
| Cost | **Free** |
| Download / limits | https://www.sec.gov/files/company_tickers.json (799 264 bytes). No API key. |
| Checksum | SHA-256 `bbffa40adbea620bba590da9a193ea14b21bfc04992f102549a2688d4e7d32df` |
| Update frequency | Periodically updated by SEC (not a contractual SLA) |
| Attribution | Attribute SEC EDGAR as source; never claim live incorporation status. |
| Restrictions | Coverage is **EDGAR issuers**, not Delaware/California SOS universe. Names are conformed EDGAR titles. No guarantee of completeness/accuracy (SEC disclaimer). |
| Status | **Approved for engineering integration behind flag OFF.** Actual full import completed on scratch Postgres. |

### 3. USA — New York DOS Active Corporations (Open NY)

| Field | Detail |
|---|---|
| Source | NYS DOS via Open NY dataset `n9v6-gdp6` |
| Geography | Entities registered with NY DOS (formation jurisdiction may be out-of-state) |
| Approx. records | **4 300 379** (downloaded 2026-10-17) |
| Fields | DOS ID, current name, filing date, county, jurisdiction, entity type, process address, … |
| Licence / terms | OPEN-NY ToU: lawful commercial reuse OK; dataset overview **forbids legal reliance** (loans/litigation/incorporation); active-only monthly snapshot |
| Cost | **Free** |
| Download | https://data.ny.gov/api/views/n9v6-gdp6/rows.csv?accessType=DOWNLOAD |
| Checksum | SHA-256 `c734fb2400fa7751443e9f11b361033c4bb8cb06bc7f7032d0f94e795a20fe18` |
| Status | **Imported on scratch** (`sourceCode=us_ny`). Flag OFF. |

### 4. USA — Florida Sunbiz quarterly corporate bulk

| Field | Detail |
|---|---|
| Source | FL Division of Corporations Sunbiz quarterly `cordata.zip` |
| Geography | FL corporations / LLCs / LPs (domestic + foreign registered in FL) |
| Approx. records | **12 987 601** all statuses · **3 818 699** active (`A`) |
| Fields | Document number, name, status, filing type, addresses, file date, FEI, … (1440-char fixed width) |
| Licence / terms | Free downloads for **informational purposes**, as-is. Not a certificate of status. |
| Cost | **Free** (public SFTP) |
| Download | `sftp://sftp.floridados.gov` → `doc/Quarterly/Cor/cordata.zip` (user `Public`) |
| Checksum | ZIP SHA-256 `f85264b1443a7f60c8a95ec69bebc9407cc87367fe5acef59a17b58068d5bee9` |
| Status | **Active subset imported on scratch** (`sourceCode=us_fl`). Flag OFF. |

### 5. USA — SEC EDGAR submissions bulk (optional expansion)

| Field | Detail |
|---|---|
| Source | `submissions.zip` nightly bulk |
| Geography | All EDGAR filers with public submission histories |
| Approx. records | Large (GB-scale ZIP; tens/hundreds of thousands of CIK JSON files) — **size must be measured before any import** |
| Fields | Current name, former names, tickers/exchanges, filing history metadata |
| Licence | Same SEC reuse FAQ; store metadata only |
| Cost | Free |
| Limits | Nightly ZIP; fair-access rate limits if using REST instead |
| Status | **Documented only — not imported in this change.** Requires capacity estimate + explicit approval before bulk load. |

## Candidates considered, not selected for phase 1

| Source | Why deferred |
|---|---|
| Companies House **API** (REST) | Useful for live checks; rate limits + API terms **not** verified for bulk redistribute. Live GLEIF/SEC path already covers live identity; CH API would be a future live UK check. |
| OpenCorporates | Commercial API / redistributor; paid tiers — **no purchase without approval**. |
| US state SOS bulk (DE, CA, NY, …) | Fragmented licences, formats, scrape ToS; high legal variance. **Assumption:** some states offer free bulk; each must be cleared individually before import. |
| SAM.gov entity registration | Federal vendor registry; separate ToS; not a general company register. |
| GLEIF golden copy | Already used as **live** Verify path; not a national company register substitute. |

## Size estimates (planning only — not loaded to Supabase)

| Dataset | Raw download | DB rough estimate (rows + indexes) |
|---|---|---|
| UK CH part1 (measured) | 70 MB ZIP → 400 MB CSV · 849 999 rows | 100k sample → **170 MB** company table; part1 full ≈ **~1.4 GB**; one-file (~5M) ≈ **4–9 GB** extrapolated |
| UK CH Basic (one file) | ~494 MB ZIP → ~1.5–2.5 GB CSV | **Do not load** until capacity/cost approval |
| US SEC tickers (measured) | 799 264 bytes JSON | **8 029** CIKs |
| US NY Open Data (measured) | 819 MB CSV · 4.3M rows | Included in scratch **~9.6 GB** US DB |
| US FL Sunbiz active (measured) | 1.7 GB ZIP → 18 GB extract · 3.8M active | Included in scratch **~9.6 GB** US DB |
| US combined scratch (NY+FL+SEC) | — | **8 127 107** unique US rows · DB **9 605 MB** |
| US submissions.zip | multi-GB | **Do not load** until measured + approved |
| Other US state SOS | varies | See `US_STATE_REGISTRIES.md` |

Peak re-import bloat can approach ~2×; plan `VACUUM` after upserts. Scratch DB after 100k UK + 8k US: **186 MB** total.

## Truthfulness rules (product)

- Bulk matches → `verification_status: "SNAPSHOT"` / facts as `STORED_RECORD`.
- `VERIFIED_REGISTRY` only when live GLEIF/SEC (or future authorised live registry) was queried.
- Never imply legal “Active” solely from a historical snapshot.
- Show country, source, snapshot date, staleness warning.

## Flags

- `NORO_VERIFY_UK_REGISTRY` must equal `"1"` to enable **any** snapshot registry SQL (UK and US rows). Kept **OFF**.
- No new production flag enabled in this work.

## Importers (non-production)

| Script | Source file | Checkpoint |
|---|---|---|
| `scripts/registry/import-uk-ch-basic.mjs` | CH Basic ZIP/CSV | `/tmp/noro-registry-checkpoints/uk-ch-basic.json` |
| `scripts/registry/import-us-sec-tickers.mjs` | `company_tickers.json` | `/tmp/noro-registry-checkpoints/us-sec-tickers.json` |

Require `REGISTRY_DATABASE_URL` (scratch). Refuse bare `DATABASE_URL` unless `REGISTRY_ALLOW_DATABASE_URL=1`.  
Tiny fixtures: `scripts/registry/fixtures/`.

## Test results (this change)

| Suite | Result | Notes |
|---|---|---|
| `registry.memory.test.ts` | **PASS** | Offline UK+US identifiers, labels, previous-name, flag-off, ambiguous cross-country |
| `registry.pg.test.ts` | **PASS** | Scratch Postgres `noro_registry_test` via `NORO_REGISTRY_TEST_DATABASE_URL` |
| `analysis.snapshot-label.test.ts` | **PASS** | UK + US → `STORED_RECORD`; live GLEIF/SEC → `VERIFIED_REGISTRY` |
| `verify.test.ts` / `billing.test.ts` | **PASS** | Existing GLEIF/quota/billing unchanged |
| `tsc --noEmit` | **PASS** | Clean |
| Real SEC file import | **PASS** | 8 029 CIKs from official JSON (sha above) |
| Real CH part1 dry-run / 100k import | **PASS** | Prior run; UK full load still gated |
| Real NY Open Data import | **PASS** | **4 300 379** rows → scratch |
| Real FL Sunbiz active import | **PASS** | **3 818 699** rows → scratch |
| US ≥1M additional unique | **PASS** | **8 119 078** beyond SEC |
| `registry.test.ts` (legacy staging `/tmp:55432`) | **SKIPPED** | Requires `NORO_REGISTRY_STAGING_PG=1` |
| Full UK one-file (~5M) DB load | **NOT RUN** | Deferred (US prioritized) |
| FL inactive (9.2M) | **NOT IMPORTED** | Active-only filter; can load later if needed |
| SEC `submissions.zip` | **NOT RUN** | Deferred |

Procedures: `BULK_IMPORT_PROCEDURE.md`, `US_STATE_IMPORT_RUN.md`. Matrix: `US_STATE_REGISTRIES.md`.

## Remaining blockers (need human approval)

1. Legal sign-off on CH public-register redistribution text beyond current attribution.
2. Explicit approval before full UK one-file load (estimated **4–9 GB** DB+indexes).
3. Decision whether to enable `NORO_VERIFY_UK_REGISTRY` after load (stays OFF).
4. Per-state commercial clearance before importing NY/FL/… open bulk (ToU + dataset caveats).
5. Optional: capacity estimate + approval for SEC `submissions.zip` (former names at scale).
6. Delaware / other paid SOS contracts — no purchase without approval.
