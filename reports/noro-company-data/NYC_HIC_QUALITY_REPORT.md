# NYC Active Home Improvement Contractor — Quality Report

**Measured:** 2026-10-19  
**Scratch DB:** `noro_registry_test` @ 127.0.0.1  
**Source:** NYC DCWP *Legally Operating Businesses* (`w7w3-xahh`)  
**Production:** unchanged  

---

## 1. Universe

| Metric | Count |
|--------|------:|
| All NYC LOB rows in scratch | 72,450 |
| All HIC licenses (any status) | 18,931 |
| **Active HIC** | **13,385** |
| Unique `companyNumber` (Active HIC) | **13,385** |
| Unique `legalName` (Active HIC) | 13,316 |
| Unique `nameNormalised` (Active HIC) | 13,307 |
| Live SODA count Active HIC (same day check) | **13,385** (exact match) |

**Duplicate rate (license ID):** 0% — each Active HIC row has a distinct `companyNumber` (`NYC-LOB-{license_nbr}`).  
**Possible same-business multi-license (shared normalised name):** **24** name groups with ≥2 Active HIC licenses (~0.18% of names).

### Status mix (HIC category)

| Status | Count |
|--------|------:|
| Active | 13,385 |
| Expired | 5,429 |
| Surrendered / Suspended / Voided / OOB / Revoked / Failed to Renew | 117 |

Pilot scope uses **Active only**.

### Provenance / dates

| Field | Value |
|-------|-------|
| `sourceCode` | `us_nyc_lob` |
| `licenceId` (internal tag) | `us-nyc-open-data-tou` |
| `snapshotDate` / retrieval | **2026-10-19** |
| `sourceUrl` | https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh |
| Publisher (dataset attribution) | Department of Consumer and Worker Protection (DCWP) |
| Portal update frequency (metadata) | **Weekly** |
| Dataset field for phone | `contact_phone` (no email/website columns) |

---

## 2. Contact fields

| Field | Orgs (Active HIC) | Unique values | Notes |
|-------|------------------:|--------------:|-------|
| Organization phone | **12,983** | **12,845** | `SOURCE_CONFIRMED` only |
| Email | **0** | 0 | Not in source dataset |
| Website | **0** | 0 | Not in source dataset |

### Phone quality (Active HIC with phone)

| Check | Count |
|-------|------:|
| Phone rows | 12,983 |
| Exactly 10 digits (after stripping non-digits) | **12,966** |
| Not 10 digits | 17 |
| Too short (&lt;7 digits) | 0 |
| Companies with &gt;1 phone row | 0 |
| Extra rows from repeated phone values | 138 |
| Phones shared by ≥2 distinct companies | **89** |

### Address completeness (Active HIC)

| Check | Count |
|-------|------:|
| Missing address line1 | **0** |
| Missing postcode | **0** |

### Corporate vs consumer email

**N/A — zero emails in this niche.** No corporate/consumer email classification applies.

---

## 3. Source-confirmed vs independently verified

| Class | Meaning here | Count |
|-------|--------------|------:|
| **SOURCE_CONFIRMED** | Value present on official NYC Open Data extract at ingest; stored with provenance | 12,983 phones |
| **Independently verified** | Live dial, SMS, mailbox, or third-party validation performed by N0RO | **0** |
| **MAILBOX_VERIFIED** | N/A (no emails) | 0 |

Do **not** describe these phones as “verified,” “validated,” or “TCPA-cleared.”

---

## 4. Usable for intended business purpose

**Intended purpose (pilot):** Organization-level phone list of **Active NYC-licensed Home Improvement Contractors** for partner-controlled outreach compliance.

| Usability tier | Definition | Count |
|----------------|------------|------:|
| A. Active HIC identity+address | Active + name + street + postcode | **13,385** |
| B. A + SOURCE_CONFIRMED phone | Tier A + phone present | **12,983** |
| C. B + 10-digit phone | Stricter dialable shape | **12,966** |
| D. Unique 10-digit phones | Deduped dial destinations | **~12,845** unique values (89 phones map to multiple cos) |

**Recommended sellable/working set for a pilot:** Tier **C/D ≈ 12.8k–13.0k** organization records with source-confirmed phones — not the full 72k NYC LOB dump, and not “all NYC contractors.”

---

## 5. Official terms / commercial reuse — unresolved questions

**Facts observed (not legal advice):**

1. Socrata dataset metadata for `w7w3-xahh` shows **`license` / `licenseId` = null** (no Creative Commons / PD / OPEN-NY-style machine tag on the dataset record).
2. Dataset is published under NYC Open Data by DCWP; portal metadata states weekly updates; Live Law / Open Data program makes many City datasets publicly downloadable.
3. NYC.gov site Terms of Use state City materials are provided **“AS IS” / “AS AVAILABLE”** without warranties (general website ToU).
4. Public accessibility and Open Data Law publication obligations **do not, by themselves, prove** that bulk **resale** of phone numbers to third-party lead buyers is permitted.
5. Phones may be business lines or personal mobiles; privacy / TCPA / state calling rules are separate from open-data publication.

**Unresolved legal questions (require counsel — no conclusion here):**

| # | Question |
|---|----------|
| L1 | Does NYC Open Data / DCWP permit **commercial redistribution or resale** of `contact_phone` as part of a paid list or API to agencies? |
| L2 | Is attribution / disclaimer language required, and does the general NYC.gov ToU or a portal-specific ToU control? |
| L3 | Are there agency-specific restrictions on using license contact phones for telemarketing / SMS? |
| L4 | What partner contractual language is required so N0RO is not representing consent or verification? |

Internal tag `us-nyc-open-data-tou` / prior “APPROVED” catalogue stance remains a **working research classification for local scratch**, not a cleared opinion for paid external distribution.

---

## 6. Artifacts

| Artifact | Location | Phones |
|----------|----------|--------|
| 100-row eval sample (git) | `fixtures/sample-nyc-hic-eval-100.csv` | Redacted (`***-***-####`) |
| 100-row eval sample (local) | `/tmp/noro-registry-data/pilot-nyc-hic/eval-100.FULL.csv` | Full — do not commit |
| Sample API JSON (redacted) | `fixtures/sample-nyc-hic-api-response.json` | Redacted |
| Prior 200-row fixture | `fixtures/sample-nyc-hic-active-200.csv` | Redacted |
| Buyer spec + pilot | `NYC_HIC_BUYER_SPEC_AND_PILOT.md` | — |
