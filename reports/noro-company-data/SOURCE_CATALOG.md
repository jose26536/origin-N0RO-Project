> **Operational note (2026-10-19):** Local scratch imports completed for samples — CO 5,000, CT 2,000, UK CH 25,000 — in addition to prior NY/FL/SEC. See `IMPORT_REPORT.md` and `US_UK_COVERAGE_MATRIX.md` for measured coverage. This catalogue remains the licence/research authority.

# N0RO Company-Data API — Free / Official Registry Open-Data Catalogue

**Research date:** 2026-10-19  
**Scope:** Official SOS / open-data / national registry sources for commercial company-data API use.  
**Priority:** FREE bulk downloads first. Paid SOS bulk feeds flagged `PAID_ONLY`.  
**Honesty rule:** Record counts are only stated when verified live (or clearly labelled secondary). Otherwise `unknown`.

### Licence stance legend (commercial API redistribution)

| Stance | Meaning |
|--------|---------|
| **APPROVED** | Free bulk/API with explicit public-domain / CC0 / CC BY / OPEN-NY-style / CH public-register “no rules” / SEC free-reuse language suitable for commercial products (still follow attribution / no-endorsement). |
| **REVIEW_REQUIRED** | Free or open download exists, but redistribution/resale terms are “informational only”, silent, conditional, stale, or need counsel/agency confirmation. |
| **REJECTED** | Free bulk commercial reuse unavailable or blocked (search-only, automated-query ban as sole path, non-commercial-only free tier, retired extract). |
| **UNKNOWN** | Existence or licence cannot be confirmed from official pages in this pass. |
| **PAID_ONLY** | Bulk register sold / subscription / database extraction fee; commercial use needs purchase + often a separate agreement. |

### Field shorthand

`Y` = present in bulk/API product · `P` = partial / companion file · `N` = not in bulk · `?` = not verified

Columns: **Name · Number · Status · Address · Officers · Email/Phone/Web**

### Already in N0RO

| Source | Code | Verified records | Notes |
|--------|------|------------------|-------|
| NY Open Data Active Corporations | `us_ny` | **4,300,486** (live SODA `count(*)` 2026-10-19) | APPROVED under OPEN-NY ToU |
| FL Sunbiz quarterly cordata | `us_fl` | ~3.8M (N0RO prior; not re-counted this pass) | REVIEW_REQUIRED — “informational purposes” |
| SEC `company_tickers.json` | `us_sec` | **10,443** (live download 2026-10-19) | APPROVED — SEC free reuse of EDGAR/gov content |

---

## 1) US States + DC

### 1A. Free / open bulk — strongest candidates for commercial reuse

| State | Product | Records | Fields (N/N/S/A/O/E) | Licence stance | Update | URLs |
|-------|---------|---------|----------------------|----------------|--------|------|
| **NY** | Active Corporations Beginning 1800 (Socrata `n9v6-gdp6`) | **4,300,486** | Y/Y/N*/Y/P**/N | **APPROVED** — OPEN-NY ToU: commercial reuse, no attribution/share-alike/pre-approval; not for “legal status” use | Monthly extract (dataset page); SODA API | https://data.ny.gov/Business/Active-Corporations-Beginning-1800/n9v6-gdp6 · API `https://data.ny.gov/resource/n9v6-gdp6.json` · ToU PDF via data.ny.gov · Companion filings `63wc-4exh` |
| **CO** | Business Entities in Colorado (`4ykn-tg5h`) | **3,124,904** | Y/Y/Y/Y/P***/N | **APPROVED** — Public Domain (dataset metadata) | Daily / weekly (portal) | https://data.colorado.gov/Business/Business-Entities-in-Colorado/4ykn-tg5h |
| **CT** | Business Registry — Business Master (`n7gp-d28j`) + Agent / Principal / Filings / Name History | **1,303,348** (master) | Y/Y/Y/Y/P/P**** | **APPROVED** — Public Domain (metadata); SOS: free, nightly on data.ct.gov | Nightly | https://data.ct.gov/Business/Connecticut-Business-Registry-Business-Master/n7gp-d28j · SOS bulk page https://portal.ct.gov/sots/business-services/bulk-data-and-images |
| **OR** | Active Businesses – ALL (`tckn-sxa6`) | **1,582,772 rows** / **567,506** distinct `registry_number` | Y/Y/?/Y/Y/N | **APPROVED** — public record / open-data portal (confirm portal ToU once; widely treated as commercial-OK) | Daily | https://data.oregon.gov/business/Active-Businesses-ALL/tckn-sxa6 |
| **PA** | Registered Businesses in PA Current (`xvd7-5r2c`) | **4,174,730 rows** / **2,376,226** distinct `filing_number` | Y/Y/?/Y/Y/N | **APPROVED** — Public Domain (reported on dataset; confirm on portal) | Weekly (reported) | https://data.pa.gov/Licenses-Certificates/Registered-Businesses-in-PA-Current-by-County-Depa/xvd7-5r2c |
| **IA** | Active Iowa Business Entities (Data Hub dataset 554) | unknown | Y/Y/?/Y/N†/N | **APPROVED** — CC BY 4.0 (data.gov harvest) | Monthly | https://data.iowa.gov/catalog/dataset/554 · CSV/JSON https://idh-be.iowa.gov/api/v1/datasets/554/rows.csv · Paid SOS API also exists ($2,400+/yr) https://api.sos.iowa.gov/ |
| **DC** | DLCP Corporate Registration (Open Data) | **505,601** (ArcGIS count) | Y/Y/Y/Y/N/Y (email) | **APPROVED** — CC BY 4.0 | Daily (modified ~daily on catalog) | https://opendata.dc.gov/datasets/DCGIS::corporate-registration · CSV https://opendata.dc.gov/api/download/v1/items/5238c4fd99c843a1bd7679a243747a8c/csv?layers=0 · catalog.data.gov |
| **AK** | Corporations / Officials / Agents CSV downloads | unknown (bot-wall blocked live count; secondary ~100k) | Y/Y/?/Y/Y/N | **REVIEW_REQUIRED** — free public CSV; no explicit commercial licence on download page; disclaimer only | unknown | https://www.commerce.alaska.gov/cbp/main/ · Corporations CSV historically `…/DBDownloads/CorporationsDownload.CSV` |
| **VT** | Bulk Database Download (bizfilings account) | unknown | Y/Y/?/?/?/N | **REVIEW_REQUIRED** — free after account; commercial redistribution not spelled out | unknown | https://bizfilings.vermont.gov/online/DatafilesSearch · https://sos.vermont.gov/business-services |
| **FL** | Sunbiz quarterly `cordata` + daily increments | ~3.8M (N0RO prior) | Y/Y/Y/Y/Y/N | **REVIEW_REQUIRED** — free SFTP; official text: “informational purposes,” “as is”; no affirmative commercial redis licence | Quarterly full + daily deltas | https://dos.fl.gov/sunbiz/other-services/data-downloads · Quarterly https://dos.fl.gov/sunbiz/other-services/data-downloads/quarterly-data/ · defs https://dos.sunbiz.org/data-definitions/cor.html · SFTP `sftp.floridados.gov` user `Public` |
| **IL** | Business Data Transparency Act bulk files (Master, Name, Agent, Annual Report, etc.) | unknown | Y/Y/?/Y/P/N | **REVIEW_REQUIRED** — free statutory bulk; “informational purposes”; **automated queries to search site prohibited**; separate paid LLC abstract sale still in admin code | Daily (reported) | https://www.ilsos.gov/data/bus-serv-home.html · Search ban: https://apps.ilsos.gov/corporatellc |
| **VA** | SCC open-data CSVs (LLC, Corp, Officer, PSA/agent, Name History, …) | Corp resource listed **465,855** rows (portal, data last updated **2024-11-14** — stale) | Y/Y/?/Y/Y/N | **REVIEW_REQUIRED** — free portal files exist but **refresh appears stalled** (last corp file Nov 2024); treat as unusable until refreshed | Claimed monthly; **observed stale** | https://data.virginia.gov/dataset/?organization=state-corporate-commission · Corp https://data.virginia.gov/dataset/corporation |
| **OH** | Monthly business reports (new / subsequent / cancelled) — **not full register** | unknown (increments only) | Y/Y/P/P/N/N | **REVIEW_REQUIRED** — free monthly **filing-event** files, not a full SOS snapshot | 2nd Saturday monthly | https://www.ohiosos.gov/business/business-reports · https://www.ohiosos.gov/businesses/business-reports/download-business-report/ |
| **TX (Comptroller only)** | Active Franchise Taxpayers (`9cir-efmm`) | **3,487,662** | Y/Y‡/Y/Y/N/N | **REVIEW_REQUIRED** — free open data; **not SOS register**; SOS file # + right-to-transact; officers in separate paid/open-records zip | Portal updated (seen 2026-10-17) | https://data.texas.gov/dataset/Active-Franchise-Taxpayers/9cir-efmm · Open-records files https://comptroller.texas.gov/data/openrec/requests/taxfiles.php |

\*NY status: dataset is **active-only** extract (no inactive status field in listed columns).  
\*\*NY officers: `chairman_name` (+ address) only — not full officer roster.  
\*\*\*CO “owner” fields exist in older descriptions; treat as incomplete vs true officer roster.  
\*\*\*\*CT email on master (`business_email_address`); officers/agents in companion datasets.  
†IA: registered agent, not officers.  
‡TX Comptroller: franchise / right-to-transact codes, not SOS entity status.

### 1B. Paid bulk / subscription (flagged PAID_ONLY)

| State | Product | Fee (published) | Fields (N/N/S/A/O/E) | Stance | Update | URLs |
|-------|---------|-----------------|----------------------|--------|--------|------|
| **CA** | bizfile BE Master Unload (+ weekly free after purchase path) | Master Unload data **$100**; images $800; both $900; weekly data unload free once set up | Y/Y/Y/Y/?/N | **PAID_ONLY** | Master + weekly | https://www.sos.ca.gov/administration/public-records-act-requests/business-entity-records · https://bizfileonline.sos.ca.gov/ · API portal https://calicodev.sos.ca.gov/ |
| **TX (SOS)** | Master Unload / daily / weekly | Master **$1,350** (previous) / **$1,750** (new per fee schedule); daily $60; weekly $20 | Y/Y/Y/Y/?/N (JSON layout PDF) | **PAID_ONLY** | Monthly master; daily/weekly updates | https://www.sos.texas.gov/corp/bulk-order.shtml · Fee PDF https://www.sos.texas.gov/corp/forms/806_boc.pdf |
| **KY** | Bulk Data Service (business + officers) | Business **$2,000/mo** commercial; non-commercial fee-waived | Y/Y/Y/Y/Y/N | **PAID_ONLY** | Daily/weekly/monthly | https://www.sos.ky.gov/bus/Pages/Bulk-Data-Service.aspx |
| **MN** | MBLS bulk / commercial licence | Commercial **$710** + licence agreement; **free for non-commercial**/media/research | Y/Y/Y/Y/?/N | **PAID_ONLY** (commercial) / REJECTED for free commercial | Monthly CSV/ZIP | https://www.sos.mn.gov/business-liens/business-liens-data/business-data-available/ · Commercial form https://sos.mn.gov/media/5124/bulkrequestcorp_commercialusers.pdf · Licence https://sos.mn.gov/media/5125/business-bulk-la.pdf |
| **IN** | INBiz Bulk Data Services | One-time **$8,000**; w/ monthly updates **$9,500** + **$500**/mo update; new-biz list $35/mo | Y/Y/Y/Y/?/N | **PAID_ONLY** | Monthly | https://inbiz.in.gov/Inbiz/BulkDataServices/Index · Rule https://www.in.gov/sos/business/files/20250326-IR-075250155FNA.pdf |
| **GA** | GTA/SOS bulk FTP **or** Corporations List | GTA: one-time **$1,000** or $100 setup + **$500/mo**; SOS shop: one-time **$500** / annual weekly **$5,000** | Y/Y/Y/Y/Y/N | **PAID_ONLY** | Monthly FTP / weekly list | https://georgia.gov/bulk-corporations-data · https://georgiasecretaryofstate.net/collections/corporations-list |
| **NC** | Business Registration Data Subscriptions | Price not published online — contact office (secondary reports ~$750 setup + $2,000/yr) | Y/Y/Y/Y/?/N | **PAID_ONLY** | Per contract | https://www.sosnc.gov/online_services/data_subscriptions/business_registration_data_subscriptions · DataSubscriptions@sosnc.gov |
| **AZ** | ACC Database Extraction | Partial **$75**; entire DB **$1,000**; commercial purpose must be stated; **may be refused** | Y/Y/Y/Y/Y/N (no phone/email/FEIN) | **PAID_ONLY** (+ commercial denial risk) | On request | Form https://www.azcc.gov/docs/default-source/corps-files/forms/m027-database-extraction-request.pdf · Fees https://azcc.gov/docs/default-source/corps-files/fee-schedules/fee-schedule-corporations.pdf |
| **MA** | Corporations Information Management System full extract | Statute: **$4,800/yr** or **$100/week** (+ images $1,200/yr) — CorpDataExport page exists; treat as paid | Y/Y/Y/Y/Y/N | **PAID_ONLY** | Weekly increments / monthly full | Reg https://www.law.cornell.edu/regulations/massachusetts/950-CMR-113-15 · Export UI https://corp.sec.state.ma.us/CorpWeb/CorpDataExport/CorpDataExport.aspx · Search https://corp.sec.state.ma.us/corpweb/corpsearch/CorpSearch.aspx |
| **NV** | Full Corporations Database Dump | **$125**; unlimited reports subscription **$500/mo** | Y/Y/Y/Y/?/N | **PAID_ONLY** | On demand | https://www.nvsos.gov/SOSServices/AnonymousAccess/PricingGuide.aspx · User guide DataDownloadUserGuide |
| **WI** | CORP51 full corporate database | **$40** per delivery (one-time/weekly/monthly); new formations **$5/mo** | Y/Y/Y/Y/N/N | **PAID_ONLY** (cheap) | Weekly/monthly | https://dfi.wi.gov/Pages/BusinessServices/BusinessEntities/CorpDataServices.aspx · Form https://dfi.wi.gov/Documents/BusinessServices/BusinessEntities/Forms/CORP51.pdf |
| **WV** | Business Organizations Database | Statute: entire DB **$12,000**; monthly updates **$1,000/mo** (request form still lists $1,750 — confirm) | Y/Y/Y/Y/?/N | **PAID_ONLY** (resale contract if reselling) | Monthly + daily/weekly new | https://apps.wv.gov/sos/bulkdata/RegistrationInformation.aspx · Form https://sos.wv.gov/sites/default/files/2026-04/BED_RequestForm.pdf · W. Va. Code §59-1-2a |
| **HI** | Entity List Builder | **$0.05/record** or **$1,000/mo** all-records weekly | Y/Y/Y/Y/Y/N | **PAID_ONLY** | On demand / weekly | http://hbe.ehawaii.gov/listbuilder/ · https://cca.hawaii.gov/breg/online/ |
| **AR** | Corporation Bulk Data Download | Fee by record count (not published as flat rate) | Y/Y/?/Y/?/N | **PAID_ONLY** | On request | https://portal.arkansas.gov/service/ar-corp-bulk-data-download/ · https://bcs.sos.arkansas.gov/data-requests |
| **SC** | Corporations bulk (historical) | Secondary: ~**$12,000/yr** (verify current) | ? | **PAID_ONLY** | unknown | Contact SC SOS Business Filings |
| **SD** | Database downloads | Secondary: ~**$1,500** setup | ? | **PAID_ONLY** | unknown | https://sdsos.gov/business-services/database-downloads.aspx |
| **UT** | Business data request | Secondary: **$125/yr** + **$0.01/record** | ? | **PAID_ONLY** | Weekly (reported) | https://secure.utah.gov/datarequest/businesses/index.html |
| **OK** | Bulk order | Paid (amount confirm with SOS) | ? | **PAID_ONLY** | Monthly (reported) | https://www.sos.ok.gov/corp/bulkorder/bulkDefault.aspx |
| **ND** | Data list requests | Paid | ? | **PAID_ONLY** | Monthly (reported) | https://www.sos.nd.gov/services/data-list-requests |
| **ME** | Bulk data | Paid (~$100 names-only reported) | P | **PAID_ONLY** | Monthly/weekly | https://www.maine.gov/sos/corporations-commissions/bulk-data |
| **NE** | Bulk | **$15 / 1,000** records (reported) | ? | **PAID_ONLY** | On request | Contact NE SOS |
| **KS** | Copies / data | ~**$200** + **K.S.A. 45-230** commercial-name restriction | ? | **PAID_ONLY** / **REJECTED** for unrestricted commercial name use | On request | https://www.sos.ks.gov/businesses/copies-and-certifications.html |
| **TN** | Full database | ~**$1,000** (reported) | ? | **PAID_ONLY** | On request | Contact TN SOS |
| **LA** | Bulk | ~**$6,900–$12,500/yr** (reported) | ? | **PAID_ONLY** | On request | Contact LA SOS |
| **MT** | Lien / business data pages | Some direct downloads for liens; entity bulk unclear/paid | ? | **UNKNOWN** / likely **PAID_ONLY** | unknown | https://sosmt.gov/business/lien-information/ |
| **NJ** | DORES bulk access (≥500 records) | Quote by volume (N.J.A.C. 17:34) | Y/Y/Y/Y/?/N | **PAID_ONLY** | On request | https://www.njportal.com/dor/businessrecords/ · Reg https://www.law.cornell.edu/regulations/new-jersey/N-J-A-C-17-34-3-2 |
| **IL (legacy sale)** | Full LLC computer file (admin code) | **$1,500** + **$400/mo** update; resale-format limits | Y/Y/Y/Y/Y/N | **PAID_ONLY** (parallel to free Transparency Act files) | Monthly modem | Ill. Admin. Code tit. 14 §178.40 |

### 1C. No free full-register bulk (search / FOIA / retired)

| State | Situation | Stance | Key URLs |
|-------|-----------|--------|----------|
| **WA** | Corporations Data Extract **retired 2024-08-30**; Advanced Search CSV export / limited search API only; commercial-purpose list restrictions under public records law | **REJECTED** (free bulk) | https://www.sos.wa.gov/corporations-charities/frequently-asked-questions-faqs/advanced-corporation-search · https://ccfs.sos.wa.gov/ |
| **DE** | No bulk product / no public bulk API (incorporation capital; data is a revenue product) | **REJECTED** | https://corp.delaware.gov/services/ |
| **MI** | MiBusiness Registry live search only; **no published bulk extract**; FOIA possible with fees | **REJECTED** (free bulk) | https://www.michigan.gov/lara/bureau-list/cscl/corps/mibrp · https://mibusinessregistry.lara.state.mi.us |
| **AL** | No bulk download of full register | **REJECTED** | https://www.sos.alabama.gov/business-entities/business-downloads |
| **MD** | Search only (Business Express) | **REJECTED** | https://egov.maryland.gov/BusinessExpress/EntitySearch/Search |
| **MO** | No bulk product | **REJECTED** | https://www.sos.mo.gov/business/corporations |
| **NH** | Inquire / individual only | **REJECTED** | https://quickstart.sos.nh.gov/online/BusinessInquire/ |
| **NM** | No self-serve full register bulk | **REJECTED** / UNKNOWN FOIA | https://www.sos.nm.gov/ |
| **ID** | Limited online lists — not confirmed as full free register | **UNKNOWN** | https://sosbiz.idaho.gov/lists |
| **MS** | Excel export with **300k row cap** reported — not a clean full free commercial product | **REVIEW_REQUIRED** | Contact MS SOS |
| **RI** | No bulk found | **REJECTED** | https://sos.ri.gov/divisions/business-services |
| **WY** | Search portal; bulk inaccessible / not offered for free | **REJECTED** | https://wyobiz.wyo.gov/Business/FilingSearch.aspx |

### 1D. Priority states often discussed — verdict snapshot

| State | Free commercial bulk? | Verdict |
|-------|----------------------|---------|
| **CA** | No | **PAID_ONLY** ($100 master unload) |
| **WA** | No | **REJECTED** — extract retired |
| **OR** | Yes | **APPROVED** open data |
| **CO** | Yes | **APPROVED** Public Domain |
| **MA** | No (statute pricing) | **PAID_ONLY** |
| **TX** | SOS no / Comptroller yes (taxpayers) | SOS **PAID_ONLY**; Comptroller **REVIEW_REQUIRED** |
| **IL** | Free Transparency Act files | **REVIEW_REQUIRED** (informational + search scrape ban) |
| **GA** | No | **PAID_ONLY** |
| **NC** | No | **PAID_ONLY** |
| **PA** | Yes | **APPROVED** |
| **OH** | Increments only | **REVIEW_REQUIRED** (not full register) |
| **MI** | No | **REJECTED** |
| **NJ** | No | **PAID_ONLY** |
| **AZ** | No | **PAID_ONLY** (+ may refuse commercial) |
| **VA** | Files exist but stale | **REVIEW_REQUIRED** |

---

## 2) United Kingdom — Companies House

| Product | Records | Fields | Licence / commercial reuse | Update | URLs |
|---------|---------|--------|----------------------------|--------|------|
| **Free Company Data Product** (Basic Company Data CSV snapshot) | unknown this pass (secondary Mar-2024 snapshot ~5.5M live companies) | **Name, number, status, category, registered office (8 addr fields), country of origin, incorporation, accounts due/last/category, confirmation statement, mortgages counts, SIC×4, LP partner counts, URI, up to 10 previous names.** **No officers, email, phone, or website in Free Product.** | **APPROVED** for public-register data: CH “imposes no rules or requirements” on use of public-register information (CDPA s.47 / Database Regs). **Not formally OGL for the Free Product** (FOI clarification). Crown copyright / OGL v3.0 applies to CH-*produced* guidance material. Customers must still obey data protection & third-party copyright; no Crown insignia. | Monthly (within 5 working days of month-end) | Download hub: https://download.companieshouse.gov.uk/en_output.html · Field PDF: https://resources.companieshouse.gov.uk/toolsToHelp/pdf/freeDataProductDataset.pdf · Products guidance: https://www.gov.uk/guidance/companies-house-data-products · Copyright/reuse: https://www.gov.uk/government/publications/companies-house-accreditation-to-information-fair-traders-scheme/public-task-copyright-and-crown-copyright |
| **Companies House Public Data API** | Live register (query) | Company profile, officers, filings, charges, insolvency, PSC (persons with significant control), document metadata/images, streaming updates | Same public-register reuse stance (**APPROVED**); free API key via Developer Hub; rate limits apply | Real-time | https://developer.company-information.service.gov.uk/ · Specs https://developer-specs.company-information.service.gov.uk/ · Auth guide |
| **URI** | Per company | Basic company JSON/XML/etc. | Same | Live | `http://data.companieshouse.gov.uk/doc/company/{companynumber}` |
| **XML Gateway** | Live | Broader paid document/data | Paid (£4.70/mo + per-item; basic company info free) | Live | https://www.gov.uk/guidance/companies-house-data-products |

**Practical note for N0RO:** Free Product = excellent bulk identity + address + SIC; use **API** for officers / PSC / filings. Do **not** claim the Free Product is “under OGL” — claim CH public-register reuse terms + compliance with UK GDPR for personal data (officers/PSC).

---

## 3) Federal / national (and global LEI)

| Source | Product | Records | Fields | Licence stance | Update | URLs |
|--------|---------|---------|--------|----------------|--------|------|
| **SEC** | `company_tickers.json` | **10,443** | Ticker, CIK, EDGAR conformed name | **APPROVED** — gov-created + EDGAR public filing content free to access/reuse | Periodic | https://www.sec.gov/files/company_tickers.json · Also `company_tickers_exchange.json` |
| **SEC** | Submissions bulk ZIP + `data.sec.gov/submissions/CIK….json` | All EDGAR filers | Names, tickers, exchanges, filing history metadata | **APPROVED** | API real-time; bulk ZIP ~03:00 ET nightly | https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip · https://www.sec.gov/search-filings/edgar-application-programming-interfaces · Fair access ≤10 req/s + User-Agent |
| **SEC** | companyfacts XBRL ZIP | Filers with XBRL | Financial facts | **APPROVED** | Nightly | https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip |
| **GLEIF** | Golden Copy / Delta (LEI-CDF, RR-CDF, Reporting Exceptions) + Concatenated Files + API | **3,466,037** LEI records (API `meta.pagination.total` 2026-10-19) | Legal name, LEI, status, jurisdiction, legal/HQ address, legal form, registration authority/number, parents (Level 2) | **APPROVED** — **CC0 1.0**; free Access Service; no IP claim on LEI/LE-RD; no false GLEIF endorsement | Golden Copy **3× daily** + deltas | https://www.gleif.org/en/lei-data/gleif-golden-copy/download-the-golden-copy · Terms https://www.gleif.org/en/meta/lei-data-terms-of-use · API https://api.gleif.org/api/v1 · Open data https://www.gleif.org/en/about/open-data/ |
| **Census CBP** | County / ZIP Business Patterns | Aggregate establishments (not companies) | Establishment counts, employment, payroll by geography/NAICS — **no company names/numbers** | **APPROVED** as public statistical product — **not a company registry** | Annual | https://www.census.gov/programs-surveys/cbp/data/datasets.html · 2023 https://www.census.gov/data/datasets/2023/econ/cbp/2023-cbp.html |
| **SAM.gov** | Entity Management API / Public Entity Extracts | Federal awardee / registrant entities (UEI) | Legal name, UEI, addresses, registration — **not SOS registry** | **REVIEW_REQUIRED** — Public entity data usable; **D&B Open Data** (pre-2022-04-04 records): attribution required, **no bulk dissemination** as D&B substitute; non-Open D&B fields **not** for commercial/resale/marketing; sensitive/FOUO APIs government-only | API / extracts | https://sam.gov/about/terms-of-use · https://open.gsa.gov/api/entity-api/ · https://open.gsa.gov/api/sam-entity-extracts-api/ |

---

## 4) Recommended N0RO load order (free commercial path)

### Tier 0 — already loaded / cleared path
1. `us_ny` Active Corporations  
2. `us_fl` Sunbiz (keep provenance “informational”; legal review before heavy redistribution claims)  
3. `us_sec` company_tickers (+ optional submissions.zip)

### Tier 1 — free bulk, strong licence (add next)
| Priority | Source | Why |
|----------|--------|-----|
| 1 | **UK Free Company Data Product** | Clear CH public-register reuse; ~monthly CSV; ~5M+ companies |
| 2 | **GLEIF Golden Copy** | CC0; global LEI join key |
| 3 | **CO** `4ykn-tg5h` | Public Domain; 3.1M |
| 4 | **CT** master + principals/agents | Public Domain; email field; officers companion |
| 5 | **PA** `xvd7-5r2c` | Public Domain; officers; dedupe by `filing_number` |
| 6 | **OR** `tckn-sxa6` | Open data; dedupe by `registry_number` |
| 7 | **DC** Corporate Registration | CC BY 4.0; email |
| 8 | **IA** Active Business Entities | CC BY 4.0 |

### Tier 2 — free but counsel / ops caution
- **IL** Transparency Act ZIPs (do not scrape search UI)  
- **AK**, **VT** free CSVs (licence silence)  
- **OH** monthly increments (coverage gap)  
- **VA** only after freshness restored  
- **TX Comptroller** as tax-status enrichment, not SOS substitute  

### Tier 3 — PAID_ONLY (needs commercial approval / budget)
Highest strategic value if purchased: **CA ($100)**, **WI ($40)**, **NV ($125)**, then **TX SOS**, **GA**, **NC**, **IN**, **KY**, **MN commercial**, **AZ** (approval risk), **MA**, **WV**, **HI**.

### Explicitly do **not** treat as free full-register corpus
**DE, WA, MI, MD, AL, MO, NH, NJ (without purchase), GA/NC/IN/KY/MN-commercial without contract.**

---

## 5) Field coverage matrix (free Tier 1 + N0RO known)

| Source | Name | Number | Status | Address | Officers | Email | Phone | Website |
|--------|------|--------|--------|---------|----------|-------|-------|---------|
| NY `n9v6-gdp6` | Y | Y | active-only | process/location/agent | chairman only | N | N | N |
| FL cordata | Y | Y | Y | Y | up to 6 | N | N | N |
| SEC tickers | Y | CIK | N | N | N | N | N | N |
| CO | Y | Y | Y | Y | partial owner/agent | N | N | N |
| CT master | Y | Y | Y | Y | companion | Y | N | N |
| OR | Y | Y | ? | Y | associated names | N | N | N |
| PA | Y | Y | ? | Y | Y (row/officer) | N | N | N |
| IA | Y | Y | active set | Y | agent only | N | N | N |
| DC | Y | Y | Y | Y | N | Y | N | N |
| UK Free Product | Y | Y | Y | Y | N | N | N | N |
| UK API | Y | Y | Y | Y | Y (+ PSC) | N | N | N |
| GLEIF | Y | LEI (+ reg #) | Y | Y | N | N | N | N |

---

## 6) Sources & method notes

- Live SODA/API counts pulled 2026-10-19 with declared User-Agent where required.  
- Secondary fee figures marked “reported” when only third-party roundups or outdated PDFs were available — confirm with the SOS before purchase.  
- Private Pierce / EntityCheck / EntityFinder / deciqAI blogs used as **leads**, then checked against official `.gov` pages.  
- This catalogue is **not legal advice**; APPROVED means “official terms appear to allow commercial reuse of the published dataset,” not a redistribution warranty for every downstream customer use (esp. personal data / mailing lists).

### Primary official URLs (quick index)

- NY: https://data.ny.gov/d/n9v6-gdp6  
- FL: https://dos.fl.gov/sunbiz/other-services/data-downloads  
- CO: https://data.colorado.gov/Business/Business-Entities-in-Colorado/4ykn-tg5h  
- CT: https://data.ct.gov/Business/Connecticut-Business-Registry-Business-Master/n7gp-d28j  
- OR: https://data.oregon.gov/business/Active-Businesses-ALL/tckn-sxa6  
- PA: https://data.pa.gov/…/xvd7-5r2c  
- IA: https://data.iowa.gov/catalog/dataset/554  
- DC: https://opendata.dc.gov/datasets/DCGIS::corporate-registration  
- IL: https://www.ilsos.gov/data/bus-serv-home.html  
- OH: https://www.ohiosos.gov/business/business-reports  
- TX SOS: https://www.sos.texas.gov/corp/bulk-order.shtml  
- TX CPA: https://data.texas.gov/dataset/Active-Franchise-Taxpayers/9cir-efmm  
- CA: https://www.sos.ca.gov/administration/public-records-act-requests/business-entity-records  
- KY: https://www.sos.ky.gov/bus/Pages/Bulk-Data-Service.aspx  
- IN: https://inbiz.in.gov/Inbiz/BulkDataServices/Index  
- MN: https://www.sos.mn.gov/business-liens/business-liens-data/business-data-available/  
- UK download: https://download.companieshouse.gov.uk/en_output.html  
- SEC tickers: https://www.sec.gov/files/company_tickers.json  
- GLEIF Golden Copy: https://www.gleif.org/en/lei-data/gleif-golden-copy/download-the-golden-copy  
- SAM ToU: https://sam.gov/about/terms-of-use  
