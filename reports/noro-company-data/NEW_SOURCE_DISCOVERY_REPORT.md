# N0RO — New Company-Data Source Discovery Report

**Date:** 2026-10-19  
**Environment:** local scratch DB `noro_registry_test` @ 127.0.0.1 only (production / Fly.io untouched)  
**Baseline corpus (pre-run):** **8,159,101** companies · **0** contacts  
**Post-run corpus:** **10,250,778** companies · **139,226** contacts  
**Net-new companies after dedupe:** **+2,091,677**  
**Disk free after run:** **~201 GB** (was ~206 GB) · DB size **12 GB**

---

## Executive result

Genuinely new APPROVED sources were researched, sampled, and imported. The prior NY/FL/SEC/CO/CT/UK-CH rows were **preserved exactly** (no deletes, no overwrite of other `sourceCode` rows). Contact fields were **zero before this run**; they are **no longer zero** — all new contacts are `SOURCE_CONFIRMED` only (never `MAILBOX_VERIFIED`).

| Metric | Value |
|--------|------:|
| Baseline companies | 8,159,101 |
| Final companies | 10,250,778 |
| **Net-new entities** | **+2,091,677** |
| Baseline contacts | 0 |
| Final contacts | 139,226 |
| Cross-source ID collisions blocked (IRS EO) | 0 |
| IRS EO jurisdictions covered | **50 US states + DC files ingested** (50 distinct `jurisdiction` values measured) |

---

## 1) Genuinely new sources discovered

Sources below were **not** previously imported into the scratch registry (and most were absent from the operational import set). Existing catalogue entries (NY/FL/CO/CT/PA/OR/DC/GLEIF/SAM) are referenced only where they remain next-step targets.

### Imported this run (APPROVED)

| Source | Code | Link | Licence | Est. universe | Sample / imported | Net-new (this source) | New fields |
|--------|------|------|---------|--------------:|------------------:|----------------------:|------------|
| **IRS EO BMF** (state extracts) | `us_irs_eo` | https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf · files `https://www.irs.gov/pub/irs-soi/eo_{st}.csv` | **APPROVED** — US federal public domain | ~1.98M nationwide (eo1–eo4 + state files) | **1,959,120** imported | **1,959,120** | EIN, 501(c) subsection, NTEE, assets/income, address; **no email/phone/web** |
| **UK Charity Commission** public extract | `uk_charity` | https://register-of-charities.charitycommission.gov.uk/en/sector-data/bulk-data · data.gov.uk OGL | **APPROVED** — OGL v3.0 | 398,790 extract rows / **171,901** registered main | **50,000** imported | **50,000** | status, CIO flag, income; **email / phone / website** |
| **CMS NPPES** weekly Type-2 orgs | `us_cms_nppes` | https://download.cms.gov/nppes/NPI_Files.html · weekly zip `NPPES_Data_Dissemination_101226_101826_Weekly_V2.zip` | **APPROVED** — federal public dissemination / FOIA bulk | Monthly full ~1.16 GB; weekly org delta smaller | **7,557** Type-2 orgs (of 32,691 weekly rows) | **7,557** | NPI, taxonomy, address; **practice phone** |
| **Iowa Active Business Entities** | `us_ia` | https://data.iowa.gov/catalog/dataset/554 · API zip-wrapped JSON/CSV | **APPROVED** — CC BY 4.0 | **348,270** (CSV line count − header) | **25,000** | **25,000** | corp #, type, agent, HO address |
| **NYC Legally Operating Businesses** | `us_nyc_lob` | https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh | **APPROVED** — NYC Open Data ToU (commercial reuse; aligned with OPEN-NY stance) | **72,452** (live SODA count) | **25,000** | **25,000** | license category/status, borough; **contact_phone** |
| **LA Active Businesses** | `us_la_biz` | https://data.lacity.org/Administration-Finance/Listing-of-Active-Businesses/6rrh-rzua | **APPROVED** — **CC0 1.0** (dataset `licenseId=CC0_10`) | **632,799** | **25,000** | **25,000** | NAICS, location account, address |

### Discovered / classified — not fully imported

| Source | Link | Licence | Size / records | Why not (fully) imported | Next action |
|--------|------|---------|----------------|--------------------------|-------------|
| **SF Registered Business Locations** | https://data.sfgov.org/Economy-and-Community/Registered-Business-Locations-San-Francisco/g8m3-pdis | **APPROVED** — PDDL | **368,449** | SODA **HTTP 428** without app token after ~500 rows | Add free Socrata app token; resume importer (`sf_biz` profile ready) |
| **Chicago Business Licenses** | https://data.cityofchicago.org/resource/r5kz-chrr | **REVIEW_REQUIRED** | **1,209,458** · sample JSON 5.2 MB held locally | City ToU allows termination of use + IP reservation — not safe for commercial API | Counsel / written confirmation before ingest |
| **CMS NPPES monthly full** | `NPPES_Data_Dissemination_October_2026_V2.zip` | **APPROVED** | **~1.16 GB** compressed | Weekly sample sufficient for validation; disk OK for full later | Download monthly; filter Entity Type=2 (~org subset) |
| **GLEIF Golden Copy** | https://www.gleif.org/en/lei-data/gleif-golden-copy/download-the-golden-copy | **APPROVED** — CC0 | ~3.47M LEI | Already in catalogue; not imported this pass | Bulk Golden Copy ingest + LEI join key |
| **PA / OR / DC open registers** | see `SOURCE_CATALOG.md` | **APPROVED** | PA ~2.4M distinct / OR ~0.57M / DC ~0.5M | PA batch hit intra-batch duplicate keys (importer needs pre-dedupe); OR/DC not re-run | Fix PA dedupe; import OR/DC samples → full |
| **OpenDataNI Register of Charities** | https://www.opendatani.gov.uk (package search: Register of Charities) | **APPROVED** — OGL | unknown (live) | Not downloaded this pass | NI charity extract |
| **OSCR (Scottish charity register)** | https://www.oscr.org.uk/about-charities/search-the-register/charity-register-download/ | **REVIEW_REQUIRED** until OGL/terms confirmed on download page | unknown | Terms page not fully confirmed in-session | Confirm licence → sample |
| **USASpending recipients** | https://api.usaspending.gov/api/v2/recipient/ | **REVIEW_REQUIRED** | API reports **~18.3M** recipient pages | Federal spend recipients ≠ SOS entities; redistribution terms need review | Legal review; UEI join only |
| **SAM.gov Entity Management** | https://open.gsa.gov/api/entity-api/ | **REVIEW_REQUIRED** (catalogue) | large | D&B / bulk dissemination limits | Do not bulk-resell; API enrichment only if approved |
| **TX Comptroller Active Franchise Taxpayers** | https://data.texas.gov/dataset/Active-Franchise-Taxpayers/9cir-efmm | **REVIEW_REQUIRED** | **~3.49M** | Not SOS; already catalogued | Optional enrichment after counsel |
| **Austin / other city portals** | e.g. data.austintexas.gov `3syk-w9eu` (**2.38M** rows) | **REVIEW_REQUIRED** until dataset identity + licence confirmed | large | Dataset identity not fully validated as company register | Validate schema + ToU |

### Rejected / paid (no purchase)

| Source | Stance | Notes |
|--------|--------|-------|
| CA / TX / GA / MA / NC / AZ / NJ SOS bulk, etc. | **PAID_ONLY** | Already catalogued; **no purchase** this run |
| WA SOS bulk extract | **REJECTED** | Retired 2024-08-30 |
| DE / MI / MD / AL full free bulk | **REJECTED** | Search-only / no free full register |

---

## 2) Licence & commercial-use assessment (summary)

| Class | Sources this pass |
|-------|-------------------|
| **APPROVED** | IRS EO BMF; UK Charity Commission (OGL v3); CMS NPPES public files; Iowa CC BY 4.0; NYC Open Data LOB; LA CC0; SF PDDL (import blocked by API 428) |
| **REVIEW_REQUIRED** | Chicago Business Licenses; SAM.gov; USASpending recipients; TX Comptroller; Austin portal dataset; OSCR pending confirmation |
| **REJECTED** | WA retired extract; DE/MI/MD/AL free-bulk paths |
| **PAID_ONLY** | CA/TX/GA/MA/NC/AZ/NJ/… SOS bulk (unchanged; not purchased) |

**Rule applied:** public visibility ≠ redistributable. REVIEW_REQUIRED and PAID_ONLY data were **not** exposed through any commercial API path.

---

## 3) Download method, size, storage, update frequency

| Source | Method | On-disk this run | Expected full storage | Update cadence |
|--------|--------|-----------------:|----------------------:|----------------|
| IRS EO state CSVs | HTTP `irs.gov/pub/irs-soi/eo_{st}.csv` | **~320 MB** across 50 states + DC | ~400–500 MB raw CSV; ~2–3 GB in PG | Monthly IRS refresh |
| UK Charity zip | Official bulk zip → JSON → NDJSON filter | zip **55 MB** · JSON ~500 MB · NDJSON **233 MB** | Full registered main ~172k → ~0.5–1 GB PG+contacts | Daily extract date observed `2026-10-19` |
| NPPES weekly | CMS zip | **6.4 MB** | Monthly full **~1.16 GB** zip; Type-2 subset TBD | Weekly + monthly |
| Iowa IDH | API returns **zip-wrapped** JSON/CSV | CSV extract **~198 MB** JSON / **348k** rows | ~0.5 GB PG for full | Monthly (portal) |
| NYC LOB | Socrata SODA | streamed | Full 72k trivial | Continuous / frequent |
| LA Active Biz | Socrata SODA | streamed | Full 633k moderate | Monthly (dataset metadata) |
| Chicago sample | Socrata (held, not ingested) | **5.2 MB** sample | ~1.2M rows if approved | Portal refresh |

---

## 4) Estimated totals vs measured samples

| Source | Estimated total | Measured sample / import |
|--------|----------------:|-------------------------:|
| IRS EO | ~1.98M | **1,959,120** (50 jurisdictions) |
| UK Charity registered main | 171,901 | **50,000** |
| NPPES Type-2 (weekly file) | 7,558 in week | **7,557** |
| Iowa | 348,270 | **25,000** |
| NYC LOB | 72,452 | **25,000** |
| LA Active | 632,799 | **25,000** |
| Chicago | 1,209,458 | 5,000 JSON sample only (not ingested) |

---

## 5) Actual records imported per source

```
sourceCode     | count
---------------+---------
us_ny          | 4,300,379   (preserved)
us_fl          | 3,818,699   (preserved)
us_irs_eo      | 1,959,120   (NEW)
uk_charity     |    50,000   (NEW)
uk_ch          |    25,000   (preserved)
us_ia          |    25,000   (NEW)
us_la_biz      |    25,000   (NEW)
us_nyc_lob     |    25,000   (NEW)
us_sec         |     8,029   (preserved)
us_cms_nppes   |     7,557   (NEW)
us_co          |     5,000   (preserved)
us_ct          |     1,994   (preserved)
```

---

## 6) Net-new entities after deduplication

- Dedupe key: `(jurisdiction, companyNumber)`.
- New sources use **non-colliding identifiers** where needed:
  - IRS: EIN as `companyNumber`, state as `jurisdiction`
  - UK Charity: `CHY-{n}` under `GB` (avoids UK Companies House numbers)
  - NYC LOB: `NYC-LOB-{license}`
  - LA: `LA-BIZ-{location_account}`
  - NPPES: 10-digit NPI
- IRS importer **skips** keys already owned by another `sourceCode` (never overwrites). Measured cross-source skips: **0**.
- **Net-new vs baseline: +2,091,677** (= 10,250,778 − 8,159,101).

---

## 7) New fields — websites, emails, phones

**Before this run: contact table = 0.**  
**After:**

| contactType | status | count |
|-------------|--------|------:|
| business_phone | SOURCE_CONFIRMED | 76,617 |
| business_email | SOURCE_CONFIRMED | 39,808 |
| website | SOURCE_CONFIRMED | 22,801 |
| **Total** | | **139,226** |

| Source | Emails | Phones | Websites |
|--------|-------:|-------:|---------:|
| uk_charity | 39,808 | 49,727 | 22,801 |
| us_nyc_lob | 0 | 19,334 | 0 |
| us_cms_nppes | 0 | 7,556 | 0 |
| us_irs_eo / us_ia / us_la_biz | 0 | 0 | 0 |

No fabricated contacts. No mailbox verification performed. Status is exclusively `SOURCE_CONFIRMED`.

---

## 8) Rejected rows, duplicates, quality limits, disk

| Issue | Detail |
|-------|--------|
| NPPES rejected rows | **25,134** weekly rows skipped (Entity Type ≠ 2 individuals) |
| UK Charity filter | Removed / linked charities excluded from import set (pre-filtered NDJSON) |
| SF import | **HTTP 428** — need Socrata app token |
| PA import attempt | Failed mid-batch on duplicate `(jurisdiction, companyNumber)` within same INSERT — needs pre-dedupe |
| Chicago | Held as REVIEW_REQUIRED — **not ingested** |
| Data quality | IRS has no website/email; many EO rows are foundations/churches; NPPES is healthcare orgs only; city licenses ≠ SOS legal entities |
| Disk | **~201 GB free**; scratch downloads **~1.3 GB**; PG DB **12 GB** |

---

## 9) Sources requiring approval or payment

| Item | Class | Ask |
|------|-------|-----|
| Chicago Business Licenses commercial redistribution | REVIEW_REQUIRED | Written ToU confirmation |
| SAM.gov / USASpending bulk commercial use | REVIEW_REQUIRED | Counsel |
| CA / TX / GA / MA / … SOS master unloads | PAID_ONLY | Budget approval before any purchase |
| Socrata app token (SF and heavy SODA) | Free tier OK | Create token (no purchase) to unblock SF |

---

## 10) Next highest-value sources to acquire

1. **Remaining UK Charity registered main** (~121,901) — same OGL pipeline; high contact yield.  
2. **CMS NPPES monthly Type-2** — nationwide healthcare orgs + phones.  
3. **Iowa full 348k** + **LA full 633k** + **NYC LOB remainder (~47k)** — already APPROVED; importers ready.  
4. **SF Registered Businesses (368k)** — APPROVED PDDL; unblock with Socrata token.  
5. **PA / OR / DC full open registers** — APPROVED; fix PA dedupe; largest remaining free SOS-style jumps.  
6. **GLEIF Golden Copy (CC0)** — LEI join key across jurisdictions.  
7. **OpenDataNI + OSCR charities** — UK national coverage beyond England & Wales.  
8. **Counsel track:** Chicago licenses, TX Comptroller, USASpending/SAM enrichment.

---

## Importers added / extended

| Script | Role |
|--------|------|
| `scripts/registry/import-irs-eo-bmf.mjs` | IRS EO BMF CSV → registry (resumable by file) |
| `scripts/registry/import-uk-charity.mjs` | Charity Commission NDJSON/zip → registry + contacts |
| `scripts/registry/import-cms-nppes.mjs` | NPPES CSV/zip Type-2 → registry + phones |
| `scripts/registry/import-open-data.mjs` | Extended: `ia`, `nyc_lob`, `la_biz`, `sf_biz` |

---

## Contact-data research (separate)

Lawful contact fields found and measured:

- UK Charity Commission official extract (OGL) — email, phone, web.  
- NYC DCWP license phone.  
- CMS NPPES organization practice telephone.

**Still not claimed:** mailbox-verified emails, scraped personal inboxes, paid enrichment APIs.  
Prior “zero contacts” statement is **superseded by the measurements above** for this scratch DB only.

---

## Boundaries respected

- No production / Fly.io / volume changes.  
- No paid dataset purchases or Stripe live charges.  
- No deletion of existing corpus rows.  
- REVIEW_REQUIRED datasets not ingested into the commercial path.
