# N0RO — Current Corpus Quality Report (Full Scratch DB)

**Measured:** 2026-10-19 (Phase 1 re-measure)  
**Environment:** `noro_registry_test` @ 127.0.0.1 only  
**Production / Fly.io / Stripe:** unchanged  

Terminology used throughout:

| Term | Meaning |
|------|---------|
| **Record / row** | One row in `NoroRegistryCompany` |
| **Unique entity** | Distinct `(jurisdiction, companyNumber)` — equals row count after upsert dedupe |
| **Contact row** | One row in `NoroRegistryContact` |
| **Unique contact value** | Distinct normalized `value` within a contact type |
| **Organization with contact** | Distinct `companyId` joined to ≥1 contact |

---

## 1. Scale after deduplication

| Metric | Measured |
|--------|---------:|
| Total company records | **11,107,319** |
| Unique `(jurisdiction, companyNumber)` | **11,107,319** (1:1 — unique constraint enforced) |
| Unique company `id` | **11,107,319** |
| Contact rows | **530,224** |
| Organizations with ≥1 contact | **277,300** |
| Named-person contact types | **0** |

Deduplication method: PostgreSQL unique key on `(jurisdiction, companyNumber)`; importers upsert with source-aware conflict handling (cross-source keys are not overwritten).

---

## 2. Entity classes (full corpus)

| Class | Records | Notes |
|-------|--------:|-------|
| **SOS / national registry** | **8,692,706** | Includes FL (REVIEW_REQUIRED) + APPROVED SOS |
| Charity / tax-exempt | 2,131,021 | IRS EO + UK Charity |
| City licensed business | 276,035 | NYC LOB + LA + Boston |
| Healthcare provider org | 7,557 | CMS NPPES Type-2 |

### 2a. SOS / national registry by source (post-dedupe)

| sourceCode | Records | Licence stance |
|------------|--------:|----------------|
| us_ny | 4,300,379 | **APPROVED** (OPEN-NY) |
| us_fl | 3,818,699 | **REVIEW_REQUIRED** (“informational”) |
| us_ia | 348,270 | **APPROVED** (CC BY 4.0) |
| us_pa | 55,733 | **APPROVED** (public domain portal) |
| us_ct | 51,483 | **APPROVED** (public domain) |
| us_co | 50,000 | **APPROVED** (public domain) |
| us_or | 35,113 | **APPROVED** (open data) |
| uk_ch | 25,000 | **APPROVED** (CH public register) |
| us_sec | 8,029 | **APPROVED** (SEC free reuse) |

**APPROVED SOS/national only (exclude FL):** **4,874,007**  
**Iowa commercialish vs nonprofit:** 314,554 vs 33,716  

**Approximate ordinary commercial entities (APPROVED SOS − IA nonprofits + city licenses):**  
≈ 4,874,007 − 33,716 + 276,035 ≈ **5,116,326**  
(FL excluded from commercial-API claims until counsel clears REVIEW_REQUIRED.)

---

## 3. Contact fields — totals, uniques, overlap

### 3a. Totals and uniques

| Field | Contact rows | Unique values | Orgs with field |
|-------|-------------:|--------------:|----------------:|
| business_email | 192,546 | **176,901** | 192,546 |
| business_phone | 234,204 | **202,854** | 234,204 |
| website | 103,474 | **99,721** | 103,474 |
| **Any contact** | 530,224 | — | **277,300** |

### 3b. Overlap (organizations)

| Pattern | Orgs |
|---------|-----:|
| Phone only | 79,683 |
| Email + phone (no web) | 51,280 |
| All three | 98,248 |
| Phone + web (no email) | 4,993 |
| Email only | 138 |
| Web only | 78 |
| Email + web (no phone) | 155 |

### 3c. By source / licence / status

| sourceCode | licenceId | status | email | phone | website |
|------------|-----------|--------|------:|------:|--------:|
| uk_charity | uk-ogl-v3 | SOURCE_CONFIRMED | 149,821 | 171,214 | 103,474 |
| us_nyc_lob | us-nyc-open-data-tou | SOURCE_CONFIRMED | 0 | 52,383 | 0 |
| us_ct | us-ct-public-domain | SOURCE_CONFIRMED | 42,725 | 0 | 0 |
| us_cms_nppes | us-cms-nppes-foia-public | SOURCE_CONFIRMED | 0 | 7,556 | 0 |
| us_boston_lic | us-boston-pddl | SOURCE_CONFIRMED | 0 | 3,051 | 0 |

**Critical commercial finding:** APPROVED SOS registries NY/FL/IA/PA/OR/CO/UK-CH/SEC contribute **0** contacts among NY/FL/IA/PA/OR/CO/UK-CH/SEC — except **Connecticut**, which exposes `business_email_address` (many are registered-agent mailboxes).

**Commercial-leaning org contacts (exclude charity + healthcare):**

| Type | Unique values (approx) | Sources |
|------|------------------------|---------|
| Phones | NYC 38,245 uniq + Boston 2,445 uniq | city licenses |
| Emails | CT 42,725 rows / ~35k non-agent-like unique | CT SOS |

Mailbox verification: **not run**. All statuses `SOURCE_CONFIRMED` only.

### 3d. Email domain breakdown

| Class | Email rows |
|-------|-----------:|
| Consumer mailboxes (gmail/yahoo/hotmail/outlook/icloud/…) | ~59,005 of charity-era set; CT mix includes many gmail |
| Org-ish domains | remainder |
| CT emails matching major registered-agent patterns | **2,794 / 42,725** (~6.5%) |
| CT emails excluding common agent patterns (distinct) | **~35,203** |

### 3e. Named business contacts vs organization-level

| Kind | Count |
|------|------:|
| Organization-level email/phone/website | 530,224 |
| Named person contacts | **0** |

---

## 4. Country

| country | Records |
|---------|--------:|
| US | ~10,910,418 |
| GB | ~196,901 |

---

## 5. Quality issues

| Issue | Measured |
|-------|----------|
| Empty legalName (major sources) | 0 |
| Malformed emails (regex) | **62** |
| Phones with &lt;7 digits | **522** |
| Duplicate `(jurisdiction, companyNumber)` | 0 (constrained) |
| PA/OR multi-row source IDs | Open-data rows collapse on filing/registry # — upsert counts ≫ unique entities |
| Staleness | Snapshot dates generally 2026-10-19; FL historical load; UK Charity extract dated 2026-10-19 |
| Low-confidence contacts | Registered-agent emails; charity consumer mailboxes; city license phones may be personal mobiles |

---

## 6. Licence / commercial-use matrix (imported sources)

| sourceCode | Licence | Commercial product use |
|------------|---------|------------------------|
| us_ny | OPEN-NY | APPROVED |
| us_fl | Sunbiz “informational” | REVIEW_REQUIRED — retain locally; do not sell as cleared |
| us_ia / us_pa / us_co / us_ct / us_or | Public domain / CC BY / open | APPROVED |
| uk_ch | CH public register | APPROVED |
| us_sec | SEC free reuse | APPROVED |
| us_irs_eo | US federal PD | APPROVED (entity type = exempt) |
| uk_charity | OGL v3 | APPROVED (charities; attribution) |
| us_la_biz | CC0 | APPROVED |
| us_nyc_lob | NYC Open Data ToU | APPROVED |
| us_boston_lic | PDDL | APPROVED |
| us_cms_nppes | Federal public | APPROVED (healthcare orgs) |

---

## 7. Storage

| Measure | Value |
|---------|------:|
| DB size | **13 GB** |
| Heap (NoroRegistry* tables) | ~9.9 GB (earlier measure) |
| Indexes | ~3.5 GB |
| Free disk | **~200 GB** (254 GB volume, ~22% used) |
| Downloads cache `/tmp/noro-registry-data` | ~2 GB |

### Projection (linear, all-in DB bytes/row ≈ 1.26 KB)

| Target rows | Projected DB | Fits in 200 GB free? |
|------------:|-------------:|----------------------|
| 25M | ~29 GB | Yes |
| 50M | ~59 GB | Yes |

Assumptions: same index mix, similar JSON address/facts size, contact ratio not increasing faster than companies. Add ~20–30% headroom for bloat/VACUUM. Hosting cost not estimated here (local scratch only).

---

## 8. What N0RO can vs cannot claim today

| Can claim (measured) | Cannot claim |
|----------------------|--------------|
| ~4.87M APPROVED SOS/national entities (excl. FL) | FL cleared for commercial redistribution |
| ~5.1M ordinary commercial-ish entities (APPROVED SOS − IA nonprofit + city licenses) | Mailbox-verified emails |
| Org-level phones for NYC/Boston licenses; CT register emails | Named officers/decision-makers |
| UK Charity + IRS EO as separate non-profit layer | “Millions of B2B emails” from SOS |
| Provenance + licence tags per row | Production API coverage = scratch counts |
