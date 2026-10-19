# Local PostgreSQL company dataset — quality report

**Generated:** 2026-10-19 (Cursor Cloud Agent VM)  
**Database audited:** `noro_registry_test` @ local PostgreSQL `127.0.0.1:5432`  
**Credentials:** not recorded in this report.

## Scope note (Mac vs this environment)

- Your Mac PostgreSQL is **not** reachable from this cloud agent or from deployed N0RO backends.
- This VM holds a **local restore** of a prior `noro_registry_test` dump (see untracked `.registry-scratch-backup/`, gitignored). Counts below are measured against that restore.
- Do **not** treat these figures as live production Supabase data.

## Schema (measured)

Table `NoroRegistryCompany` (8,127,107 rows) columns:

| Column | Role |
|---|---|
| `id` | Primary key |
| `jurisdiction`, `companyNumber` | Unique registry identity |
| `legalName`, `nameNormalised` | Legal name + search key |
| `status`, `companyType`, `incorporationDate` | Registry status / form |
| `registeredAddress` | Filing address (JSON text or `{}`) |
| `facts` | Source-specific metadata JSON (no contacts) |
| `flags` | JSON flags (currently `{}`) |
| `inConservative` | Always `true` in this snapshot |
| `source`, `sourceUrl`, `sourceCode`, `sourceRecordId` | Provenance |
| `licenceId`, `datasetTags`, `snapshotDate` | Licence / dataset tags |
| `updatedAt`, `lastSeenAt` | Timestamps |
| `country`, `recordStatus` | Geography / record lifecycle |

`NoroRegistryPreviousName`: **0** rows.

**Absent from this database (measured):** website, domain, email, phone, named contact, industry SIC/NAICS as first-class columns, email verification status. Fact-key scan (SYSTEM sample + full-table ILIKE for contact-like keys) found **0** email/phone/website/domain/contact fields.

## Measured coverage

| Metric | Count |
|---|---:|
| Total companies | **8,127,107** |
| Unique domains | **0** (no domain field) |
| With websites | **0** |
| With emails | **0** |
| With phones | **0** |
| With named contacts | **0** |
| Verified contacts | **0** (none present) |
| Unverified contacts | **0** (none present) |
| Country = US | **8,127,107** (100%) |
| Country ≠ US (incl. UK) | **0** |
| Empty legal name | 0 |
| Empty `nameNormalised` | 22 |
| Empty company number | 0 |
| Empty registered address string | 0 |
| Very short address (`{}` / &lt;8 chars) | 8,029 (all SEC filers) |
| Missing `sourceUrl` / `licenceId` | 0 |
| Duplicate `nameNormalised` groups | 229,556 (467,079 rows) |
| Same `companyNumber` in &gt;1 jurisdiction | 5,683 |

### By source

| sourceCode | Rows | licenceId | Snapshot window |
|---|---:|---|---|
| `us_ny` | 4,300,379 | `us-ny-open-ny` | dataset ~2026-10-01 |
| `us_fl` | 3,818,699 | `us-fl-sunbiz-informational` | dataset ~2026-10-07 |
| `us_sec` | 8,029 | `us-sec-edgar-public` | 2026-10-17 |

`updatedAt` / `lastSeenAt` range: **2026-10-17 → 2026-10-18**.  
`inConservative` = true for all rows. `recordStatus` = `active` for all rows.

### Industry

No dedicated industry column. `companyType` is entity form (e.g. DOMESTIC LLC, FLAL, SEC EDGAR filer), not NAICS/SIC.

## Secondary local dataset (not in PostgreSQL registry)

Free-prospects CSV from the separate free-pipeline work (on branch `cursor/free-b2b-prospects-7d36`, not this DB):

| Metric | Count |
|---|---:|
| Rows | 10,000 |
| With domain | 3,084 |
| With websiteUrl | 3,070 |
| With email (`discovered_unverified`) | 376 |
| With phone | 69 |
| Named contact | 281 |

That CSV is **not** loaded into `noro_registry_test` and must not be marketed as the registry API corpus until rights and hosting are approved.

## Safe public sample (registry identity only)

SEC (no street address in this snapshot):

| jurisdiction | companyNumber | legalName | sourceCode | licenceId |
|---|---|---|---|---|
| US | 0001084869 | 1 800 FLOWERS COM INC | us_sec | us-sec-edgar-public |
| US | 0001770787 | 10x Genomics, Inc. | us_sec | us-sec-edgar-public |

NY / FL samples contain public filing addresses from open government datasets; omitted here to keep the report short. API responses include address + full provenance when authorised.

## Product implication (evidence-based)

This PostgreSQL corpus is a **US legal-entity registry** (NY Open Data + FL Sunbiz informational + SEC tickers). It does **not** currently support a contact-data product claim (emails/phones/people). Commercial messaging must describe **company registry / identity lookup**, optionally paired with N0RO Verify (GLEIF/SEC), and must not claim Apollo/ZoomInfo-style contact coverage.
