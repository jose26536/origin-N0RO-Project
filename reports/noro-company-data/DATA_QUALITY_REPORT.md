# Local PostgreSQL company dataset — quality report

**Updated:** 2026-10-19 (after national acquisition samples)  
**Database:** `noro_registry_test` @ local PostgreSQL `127.0.0.1:5432`  
**Credentials:** not recorded.

## Scope

- Counts are from the **local scratch** restore + today’s sample imports.
- Mac Postgres / Fly production were **not** modified.
- Contact fields are a **separate product** (`NoroRegistryContact`); entity existence ≠ contact availability.

## Measured coverage

| Metric | Count |
|---|---:|
| Total companies | **8,159,107** |
| Unique domains (first-class) | **0** |
| Companies with website field | **0** |
| Companies with email on entity row | **0** |
| `NoroRegistryContact` rows | **0** |
| Mailbox-verified emails | **0** |
| Named decision-maker contacts | **0** |
| Country GB (UK CH sample) | **25,000** |
| Country US | **8,134,107** |
| DB size | **9,649 MB** |

### By sourceCode

| sourceCode | Rows | Licence class |
|---|---:|---|
| `us_ny` | 4,300,379 | APPROVED |
| `us_fl` | 3,818,699 | REVIEW_REQUIRED |
| `uk_ch` | 25,000 | APPROVED (public register) |
| `us_sec` | 8,029 | APPROVED |
| `us_co` | 5,000 | APPROVED |
| `us_ct` | 2,000 | APPROVED |

## Schema notes

Entity table: legal identity + provenance (`source`, `sourceUrl`, `licenceId`, `snapshotDate`, `sourceCode`, …).  
`facts` JSON holds source-specific metadata (SIC, usage notes) — **not** a contact store.  
Contact table (additive): `contactType`, `value`, `status` ∈ {DISCOVERED, SOURCE_CONFIRMED, SYNTAX_VALID, MAILBOX_VERIFIED, UNVERIFIED}.

## Completeness / duplicates (prior full NY/FL measurement)

| Check | Result |
|---|---|
| Empty legal names | 0 |
| Duplicate `nameNormalised` groups | 229,556 (historical NY/FL) |
| Same companyNumber across jurisdictions | 5,683 |
| Very short addresses (`{}`, SEC) | 8,029 |

## Product implication

Still **not** a contact-data replacement corpus. Expansion today adds **UK identity samples** and **Colorado/Connecticut open-data samples**. Full US50 coverage remains blocked by paid/unavailable SOS feeds for most states — see `US_UK_COVERAGE_MATRIX.md`.
