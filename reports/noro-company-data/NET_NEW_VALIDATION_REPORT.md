# N0RO — Validation Report: Net-New Records & SOURCE_CONFIRMED Contacts

**Validation date:** 2026-10-19  
**Environment:** scratch DB `noro_registry_test` @ 127.0.0.1 only  
**Production / Fly.io / Stripe / paid purchases:** unchanged  

This report validates the discovery-pass cohort of **+2,091,677** net-new companies and **139,226** contacts, then records continued safe local acquisition after that snapshot.

---

## A. Frozen discovery-pass cohort (validated)

| Metric | Value |
|--------|------:|
| Baseline companies (pre-discovery) | 8,159,101 |
| Companies after discovery pass | 10,250,778 |
| **Net-new companies** | **2,091,677** |
| Baseline contacts | 0 |
| Contacts after discovery pass | **139,226** |
| All contact statuses | `SOURCE_CONFIRMED` only (0 `MAILBOX_VERIFIED`) |

### A1. Exact field breakdown of the 139,226 contacts

| contactType | status | rows | unique values | companies with this type |
|-------------|--------|-----:|--------------:|-------------------------:|
| `business_phone` | SOURCE_CONFIRMED | **76,617** | 67,543 | 76,617 |
| `business_email` | SOURCE_CONFIRMED | **39,808** | 36,682 | 39,808 |
| `website` | SOURCE_CONFIRMED | **22,801** | 21,659 | 22,801 |
| **Total** | | **139,226** | — | — |

No other contact field types were written (`fax`, personal name, social handle, etc. = 0).

Website hostnames (normalized): **20,861** unique hostnames among the 22,801 website rows.

### A2. Unique companies with ≥1 contact

| Measure | Count |
|---------|------:|
| Distinct `companyId` with any contact | **76,737** |
| Distinct `(jurisdiction, companyNumber)` with any contact | **76,737** |

Companies with email + phone + website all present: **21,228** (subset of UK Charity).

### A3. Unique emails and phones (discovery cohort)

| Field | Unique values |
|-------|--------------:|
| Email addresses | **36,682** |
| Phone numbers | **67,543** |
| Website URLs | **21,659** |
| Website hostnames | **20,861** |

### A4. Contact provenance & licence (discovery cohort)

| sourceCode | licenceId | Licence class | email | phone | website |
|------------|-----------|---------------|------:|------:|--------:|
| `uk_charity` | `uk-ogl-v3` | **APPROVED** (OGL v3.0) | 39,808 | 49,727 | 22,801 |
| `us_nyc_lob` | `us-nyc-open-data-tou` | **APPROVED** (NYC Open Data ToU) | 0 | 19,334 | 0 |
| `us_cms_nppes` | `us-cms-nppes-foia-public` | **APPROVED** (federal public dissemination) | 0 | 7,556 | 0 |

Sources with **zero** contacts in this cohort: `us_irs_eo`, `us_ia`, `us_la_biz`.

### A5. Organization-level vs personal; reuse restrictions

| Aspect | Finding |
|--------|---------|
| Intended level | **Organization / registered-entity contacts** from official extracts (charity register contact fields; NYC license business phone; NPPES organization practice phone). |
| Personal-mailbox heuristic (email) | Of 39,808 emails: **14,051** on common consumer domains (gmail/yahoo/hotmail/outlook/icloud/aol/…); **25,757** on other (typically org) domains. Consumer-mailbox rows are still **register-published charity contact emails**, not scraped personal inboxes — but they may identify individuals. |
| Status | All `SOURCE_CONFIRMED`. **None** mailbox-verified. |
| Reuse — UK Charity (OGL v3) | Commercial reuse allowed with attribution / OGL notice; must not suggest Crown/Commission endorsement. |
| Reuse — NYC Open Data | Commercial reuse under NYC Open Data terms; not a substitute for licence legal status. |
| Reuse — CMS NPPES | Federal public file; org practice phones are public registry fields. Do not imply CMS endorsement. |
| Product rule | Do not market as “verified emails.” Prefer org-domain contacts for outbound; treat consumer-mailbox charity emails as sensitive. |

### A6. Source-by-source counts after dedupe (discovery cohort)

Live `(jurisdiction, companyNumber)` unique rows — **not** raw file line counts:

| sourceCode | Companies after dedupe | Notes |
|------------|-----------------------:|-------|
| `us_irs_eo` | **1,959,120** | 50 US jurisdictions; EIN key; 0 cross-source overwrites |
| `uk_charity` | **50,000** | `CHY-{n}` under GB; registered main only |
| `us_ia` | **25,000** | Iowa SOS-style active entities (sample) |
| `us_nyc_lob` | **25,000** | Prefixed `NYC-LOB-*` (avoids NY DOS collision) |
| `us_la_biz` | **25,000** | Prefixed `LA-BIZ-*`; CC0 |
| `us_cms_nppes` | **7,557** | Type-2 orgs from weekly file |
| **Sum** | **2,091,677** | Matches net-new exactly |

Preserved prior corpus (unchanged):

| sourceCode | Count |
|------------|------:|
| us_ny | 4,300,379 |
| us_fl | 3,818,699 |
| uk_ch | 25,000 |
| us_sec | 8,029 |
| us_co | 5,000 |
| us_ct | 1,994 |

### A7. Ordinary commercial vs specialized entities (discovery cohort)

| Class | sourceCode(s) | Companies | Share of net-new |
|-------|---------------|----------:|-----------------:|
| Tax-exempt / charity | `us_irs_eo` + `uk_charity` | 2,009,120 | **96.1%** |
| City licensed businesses | `us_nyc_lob` + `us_la_biz` | 50,000 | 2.4% |
| State registry commercial (sample) | `us_ia` | 25,000 | 1.2% |
| Healthcare provider orgs | `us_cms_nppes` | 7,557 | 0.4% |

**Iowa sample detail (25k):** ~23,655 commercial-entity types vs ~1,345 non-profit types.

**IRS EO:** overwhelmingly 501(c)(3) (`subsection=03`: 1,636,711 of 1,959,120). These are **not** ordinary for-profit SOS registrants.

**Product implication:** the +2.09M expansion is **coverage-rich but commercial-SOS-light**. Contact yield is concentrated in UK charities + licensed/healthcare phones — measure “usable B2B contact coverage” separately from “entity count.”

### A8. Storage at discovery-pass end

| Measure | Value |
|---------|------:|
| PostgreSQL DB size | **12 GB** |
| `NoroRegistryCompany` relation | ~12 GB |
| `NoroRegistryContact` relation | ~77 MB |
| Free disk | **~201 GB** (of 254 GB) |
| Growth vs ~9.65 GB earlier baseline corpus | **~+2.35 GB** |

---

## B. Continued acquisition after validation (same session)

Safe APPROVED imports continued with disk headroom remaining.

### B1. Current scratch DB (post-continuation)

| Metric | Value |
|--------|------:|
| Total companies | **10,895,248** |
| Net-new vs original baseline 8,159,101 | **+2,736,147** |
| Total contacts | **487,499** |
| Companies with ≥1 contact | **234,575** |
| DB size | **13 GB** |
| Contacts relation | **267 MB** |
| Free disk | **~200 GB** (22% used) |

### B2. Live source counts after dedupe (current)

| sourceCode | Companies | In prior catalogue? | New this programme? |
|------------|----------:|---------------------|---------------------|
| us_ny | 4,300,379 | Yes (imported) | Preserved |
| us_fl | 3,818,699 | Yes (imported) | Preserved |
| **us_irs_eo** | **1,959,120** | **No** | **Yes — NEW** |
| **us_ia** | **348,270** | Catalogued, not imported | Full import |
| **uk_charity** | **171,901** | **No** | **Yes — NEW** (full registered main) |
| **us_la_biz** | **150,000** | **No** | **Yes — NEW** (sample of 632,799) |
| **us_nyc_lob** | **72,450** | **No** | **Yes — NEW** (~full 72,452) |
| uk_ch | 25,000 | Yes | Preserved sample |
| us_pa | 14,800 | Catalogued | Sample (25k fetch → 14,800 unique filing #s) |
| us_or | 8,464 | Catalogued | Sample (25k fetch → 8,464 unique registry #s) |
| us_sec | 8,029 | Yes | Preserved |
| **us_cms_nppes** | **7,557** | **No** | **Yes — NEW** |
| us_co | 5,000 | Yes | Preserved sample |
| **us_boston_lic** | **3,585** | **No** | **Yes — NEW** (PDDL; 3,603 file rows) |
| us_ct | 1,994 | Yes | Preserved sample |

### B3. Current contact field breakdown

| contactType | rows | unique values | companies |
|-------------|-----:|--------------:|----------:|
| business_phone | 234,204 | 202,854 | 234,204 |
| business_email | 149,821 | 141,675 | 149,821 |
| website | 103,474 | 99,721 | 103,474 |
| **Total** | **487,499** | | **234,575** cos |

Provenance (current):

| sourceCode | licenceId | email | phone | website |
|------------|-----------|------:|------:|--------:|
| uk_charity | uk-ogl-v3 | 149,821 | 171,214 | 103,474 |
| us_nyc_lob | us-nyc-open-data-tou | 0 | 52,383 | 0 |
| us_cms_nppes | us-cms-nppes-foia-public | 0 | 7,556 | 0 |
| us_boston_lic | us-boston-pddl | 0 | 3,051 | 0 |

Email domain heuristic (current): **58,843** consumer-mailbox / **90,978** orgish-domain of 149,821 emails.

### B4. Entity-class mix (entire DB, current)

| entity_class | Companies |
|--------------|----------:|
| sos_or_national_registry | 8,530,635 |
| charity_or_tax_exempt | 2,131,021 |
| city_licensed_business | 176,035+ (LA growing) |
| healthcare_provider_org | 7,557 |

Iowa full: **314,554** commercialish vs **33,716** non-profit entity types.

---

## C. New datasets not already in SOURCE_CATALOG

| Dataset | Link | Licence | Status |
|---------|------|---------|--------|
| IRS EO BMF | https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf | Public domain | **Imported** |
| UK Charity Commission extract | https://register-of-charities.charitycommission.gov.uk/en/sector-data/bulk-data | OGL v3 | **Imported** (full registered main) |
| CMS NPPES | https://download.cms.gov/nppes/NPI_Files.html | Federal public | **Imported** (weekly Type-2) |
| NYC Legally Operating Businesses | https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh | NYC Open Data | **Imported** (~full) |
| LA Active Businesses | https://data.lacity.org/Administration-Finance/Listing-of-Active-Businesses/6rrh-rzua | **CC0** | **Imported** 150k / 633k |
| Boston Licensing Board Licenses | https://data.boston.gov/dataset/licensing-board-licenses | **PDDL** | **Imported** 3,585 |
| SF Registered Business Locations | https://data.sfgov.org/.../g8m3-pdis | PDDL | APPROVED; HTTP 428 without Socrata token |
| Chicago Business Licenses | https://data.cityofchicago.org/resource/r5kz-chrr | REVIEW_REQUIRED | Sample held; **not ingested** |
| Denver Open Data (CC BY 3.0 hub) | https://www.denvergov.org/opendata · CC BY 3.0 | APPROVED w/ attribution | Next candidate |
| Boston Active Food Establishment Licenses | data.boston.gov | PDDL | Next candidate |

Catalogued-but-not-previously-imported (now sampled/full): Iowa (full), PA (sample), OR (sample).

---

## D. Boundaries

- No production DB or API deploy.  
- No Fly.io machine/volume/DB changes.  
- No live Stripe.  
- No paid SOS / data-provider purchases.  
- Existing NY/FL/SEC/CO/CT/UK-CH rows preserved.  
- REVIEW_REQUIRED (Chicago) not exposed commercially.

---

## E. Recommended next local acquisitions

1. **LA remainder** (~483k) — CC0, importer ready, disk OK.  
2. **SF** — unblock with free Socrata app token.  
3. **PA / OR / DC full** — largest remaining free SOS-style jumps.  
4. **NPPES monthly Type-2** — nationwide healthcare orgs + phones.  
5. **GLEIF Golden Copy** — CC0 LEI join (catalogued).  
6. **Denver / Boston food licenses** — CC BY / PDDL city coverage.  
7. Keep marketing claims honest: **entity growth ≠ commercial SOS growth ≠ verified contact coverage**.
