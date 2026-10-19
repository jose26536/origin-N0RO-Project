# N0RO — New Commercial Source Discovery

**Date:** 2026-10-19  
**Goal:** Ordinary active businesses (SOS / company registers / commercially licensed traders), not charity/healthcare inflation.  
**Constraint:** Free / APPROVED commercial reuse only; no purchases.

Compared against `SOURCE_CATALOG.md` and currently imported `sourceCode` values.

---

## 1. Sources imported this commercial-focus pass

| Source | Code | URL | Coverage | Approx universe | Fields | Licence | Imported (post-dedupe) | Net-new vs prior scratch | Contacts |
|--------|------|-----|----------|----------------:|--------|---------|-----------------------:|-------------------------:|----------|
| PA Registered Businesses | `us_pa` | https://data.pa.gov/.../xvd7-5r2c | Pennsylvania | ~4.17M rows / ~2.4M distinct filing # | name, filing #, address, type | **APPROVED** PD | **55,733** | +40,933 vs earlier 14.8k sample | none |
| Oregon Active Businesses | `us_or` | https://data.oregon.gov/.../tckn-sxa6 | Oregon | ~1.58M rows / ~0.57M distinct | registry #, name, address, type | **APPROVED** | **35,113** | +26,649 vs earlier 8.5k | none |
| Colorado Business Entities | `us_co` | https://data.colorado.gov/.../4ykn-tg5h | Colorado | ~3.12M | entity id, name, status, address | **APPROVED** PD | **50,000** | +45,000 vs prior 5k | none |
| Connecticut Business Master | `us_ct` | https://data.ct.gov/.../n7gp-d28j | Connecticut | ~1.30M | account #, name, status, **business_email_address** | **APPROVED** PD | **51,483** | +49,489 vs prior 1,994 | **42,725** emails |
| LA Active Businesses (more) | `us_la_biz` | https://data.lacity.org/.../6rrh-rzua | City of LA | 632,799 | location account, NAICS, address | **APPROVED** CC0 | **200,000** | +50,000 this pass (was 150k) | none |

CT mapper updated for current SODA schema (`accountnumber`, `date_registration`, `business_email_address`).

**Commercial SOS net-new this pass (approx):** PA+OR+CO+CT expansions ≈ **+162k** unique entities (post-dedupe), plus LA +50k licensed businesses.

---

## 2. Genuinely new candidates (not previously imported / thin in catalogue)

### 2A. High priority — ordinary commercial, free, licence-clear

| Source | URL | Geo / type | ~Records | Fields | Licence evidence | Contact fields | Update | Cost | New? |
|--------|-----|------------|---------:|--------|------------------|----------------|--------|------|------|
| **LA Active Businesses remainder** | data.lacity.org `6rrh-rzua` | LA city / active biz | ~433k left | NAICS, address | **CC0** (confirmed `licenseId=CC0_10`) | none | Monthly | Free | Partially imported |
| **SF Registered Business Locations** | data.sfgov.org `g8m3-pdis` | SF / registered biz | 368,449 | DBA, address, NAICS | **PDDL** | none | Daily | Free | NEW — HTTP 428 without Socrata app token |
| **Boston Licensing Board** (done) | data.boston.gov | Boston licenses | 3,603 | name, phone, category | **PDDL** | day_phone | Portal | Free | NEW — imported 3,585 |
| **Boston Active Food Establishment Licenses** | data.boston.gov | Boston food | unknown | license, address | **PDDL** | ? | Portal | Free | NEW — not imported |
| **Denver Open Data business/lodging licenses** | denvergov open data hub | Denver | varies | license, address | Hub states **CC BY 3.0** | varies | Hub | Free | NEW — attribution required |
| **UK local NNDR / business rates** (e.g. Hounslow, York, Salford) | data.gov.uk packages | UK trading premises | per council (1k–50k+) | ratepayer name, property address | **OGL** on many packages | rarely email | Quarterly/annual | Free | NEW — Hounslow direct CSV link returned HTML; need working resource URL |
| **GLEIF Golden Copy** | gleif.org | Global LEI | ~3.47M | legal name, LEI, address, reg # | **CC0** | none | 3× daily | Free | Catalogued, **not imported** |
| **DC Corporate Registration full** | opendata.dc.gov | DC | ~505k | name, status, **email** | **CC BY 4.0** | email | Daily | Free | Catalogued — sample path exists, not bulk-imported |
| **PA / OR / CO / CT remainder** | state portals above | State SOS-style | millions left | registry fields | APPROVED | CT email only | Nightly–weekly | Free | Catalogued — expand |

### 2B. Useful but REVIEW_REQUIRED / do not ingest for commercial API yet

| Source | Why held |
|--------|----------|
| Chicago Business Licenses (`r5kz-chrr`) | City ToU termination + IP reservation |
| TX Comptroller Active Franchise Taxpayers | Free open data but not SOS; redistribution stance unclear |
| FL Sunbiz (already loaded) | “Informational purposes” — keep offline until counsel |
| USASpending / SAM.gov | Federal recipients; bulk commercial limits / D&B issues |
| AK / VT free CSVs | No explicit commercial licence on download pages |

### 2C. PAID_ONLY — excluded (no purchase)

CA, TX SOS, GA, MA, NC, AZ, NJ, MN commercial, KY, etc. — see `SOURCE_CATALOG.md`.

### 2D. Explicitly de-prioritized for commercial goal

| Source | Reason |
|--------|--------|
| Further IRS EO / UK Charity bulk | Already large; inflate non-commercial share |
| Further NPPES | Healthcare-specific |
| More charity OpenDataNI/OSCR | Valuable later; not first commercial wedge |

---

## 3. UK Companies House

| Product | Status |
|---------|--------|
| Basic Company Data bulk | Catalogued APPROVED; scratch has **25,000** sample only |
| Full UK CH (~5M+) | Highest UK commercial value; needs bulk zip download + long import; disk OK (~200 GB free) |
| CH API | Rate-limited live; not a bulk substitute |

**Next commercial UK action:** full Basic Company Data snapshot import (OGL / public register reuse stance already APPROVED in catalogue).

---

## 4. Contact-bearing commercial sources (reuse permitted)

| Source | Contact type | Commercial usefulness |
|--------|--------------|----------------------|
| CT SOS master | business email | Mixed — ~6.5% registered-agent; remainder often org or personal mailbox on file |
| NYC Legally Operating Businesses | phone | Strong for licensed trades (HIC, electronics, etc.) |
| Boston Licensing Board | day_phone | Small but clean PDDL |
| DC Corporate Registration | email | Not bulk-imported yet |
| UK Charity | email/phone/web | High volume but **non-commercial entities** |

**Gap:** Major SOS dumps (NY, IA, PA, OR, CO) have **no** website/email/phone in bulk.

---

## 5. Recommended acquisition order (commercial)

1. Finish **LA CC0** (~433k) + unblock **SF PDDL** (Socrata token).  
2. Expand **PA / OR / CO / CT** toward full distinct counts.  
3. Import **DC CC BY** (emails).  
4. Import **UK CH Basic full** snapshot.  
5. Add **GLEIF CC0** as join key.  
6. UK **NNDR** councils with working OGL CSVs (trading locations).  
7. Hold Chicago / SAM / paid SOS.

---

## 6. Importer / engineering notes

- `scripts/registry/import-open-data.mjs`: `--offset`, intra-batch dedupe, CT schema fix, Boston/LA/NYC/IA profiles.  
- PA/OR: API row counts ≠ unique entities — always report post-dedupe DB counts.  
- SF: needs free Socrata application token to avoid HTTP 428.
