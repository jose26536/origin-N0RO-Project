# Registry importers (non-production)

Import UK Companies House Basic Company Data and US SEC `company_tickers.json` into `NoroRegistryCompany`.

**Never point these at Supabase production.** Require explicit `REGISTRY_DATABASE_URL` (or `DATABASE_URL` only when `REGISTRY_ALLOW_DATABASE_URL=1`).

Full procedure, checksums, rollback, and measured metrics:  
[`docs/noro-data/BULK_IMPORT_PROCEDURE.md`](../../docs/noro-data/BULK_IMPORT_PROCEDURE.md)

## Prerequisites

1. Apply migrations `20261016000000_noro_registry_company` and `20261017170000_noro_registry_multi_source` on a **scratch** Postgres with `pg_trgm`.
2. `ALTER DATABASE <db> SET pg_trgm.similarity_threshold = 0.6;`
3. Node 22+, network access to Companies House / SEC (User-Agent required for SEC).

## US SEC tickers

```bash
export REGISTRY_DATABASE_URL='postgresql://…scratch…'
export SEC_USER_AGENT='NORO Registry Importer (contact@example.com)'
node scripts/registry/import-us-sec-tickers.mjs
# or --file=/path/to/company_tickers.json  --dry-run --batch-size=200
```

Dedupes to one row per CIK. Checkpoint: `$REGISTRY_CHECKPOINT_DIR/us-sec-tickers.json`.

## UK Companies House Basic

Index: https://download.companieshouse.gov.uk/en_output.html  
Prefer part files for representative loads; full one-file only after capacity approval.

```bash
export REGISTRY_DATABASE_URL='postgresql://…scratch…'
node scripts/registry/import-uk-ch-basic.mjs \
  --zip=/path/to/BasicCompanyData-2026-10-01-part1_7.zip \
  --snapshot-date=2026-10-01 --dry-run
# load: --limit=100000 --batch-size=200 --checkpoint-every=25000
# resume: --resume
# fixtures: --csv=scripts/registry/fixtures/uk-sample.csv --snapshot-date=2026-10-01 --dry-run
```

Official CH CSVs pad some header names with a leading space; the importer trims headers.

## US state registries (NY Open Data + FL Sunbiz)

```bash
export REGISTRY_DATABASE_URL='postgresql://…scratch…'
# New York (~4.3M active entities)
node scripts/registry/import-us-state.mjs \
  --source=ny --file=/path/active-corporations.csv \
  --snapshot-date=2026-10-01 --retrieved-at=2026-10-17

# Florida active only (~3.8M of ~13M quarterly)
node scripts/registry/import-us-state.mjs \
  --source=fl --dir=/path/cordata-extract --active-only \
  --snapshot-date=2026-10-07 --retrieved-at=2026-10-17
```

Measured run + terms notes: [`docs/noro-data/US_STATE_IMPORT_RUN.md`](../../docs/noro-data/US_STATE_IMPORT_RUN.md).

## APPROVED open-data portals (CO, CT, PA, OR, DC)

```bash
export REGISTRY_DATABASE_URL='postgresql://…scratch…'
node scripts/registry/import-open-data.mjs --source=co --limit=5000
node scripts/registry/import-open-data.mjs --source=ct --limit=2000
node scripts/registry/import-open-data.mjs --source=pa --dry-run --limit=20
```

Only `APPROVED` licence classes ingest. Emails (if any) go to `NoroRegistryContact` as `SOURCE_CONFIRMED`, never `MAILBOX_VERIFIED`.

National acquisition reports: [`reports/noro-company-data/`](../../reports/noro-company-data/).

## Flags

Importers do **not** enable `NORO_VERIFY_UK_REGISTRY`. Product remains flag-off until legal approval.
