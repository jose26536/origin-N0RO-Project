# N0RO registry import toolkit (local / scratch only)

Committed, testable import pipeline for US national registry jobs.

**Does not deploy. Does not resize Fly volumes. Does not enable purchases.**

## Scripts

| Script | Purpose |
|---|---|
| `import-us-state.mjs` | NY Open NY CSV or FL Sunbiz `cordataN.txt` → `NoroRegistryCompany` |
| `import-us-sec-tickers.mjs` | SEC `company_tickers.json` → `NoroRegistryCompany` |
| `import-idempotency.test.mjs` | Mapper + disk gate + upsert/resume idempotency tests |

Legacy copies under `scripts/registry/` remain gitignored for local scratch; prefer this toolkit.

## Requirements

- Scratch Postgres with `NoroRegistryCompany` schema applied
- `REGISTRY_DATABASE_URL=postgresql://…@127.0.0.1:5432/noro_registry_test`
- Never point these scripts at production `DATABASE_URL` unless you intentionally set `REGISTRY_ALLOW_DATABASE_URL=1` (still loopback-only for Company Data HTTP)

## Examples

```bash
# NY (full Open NY download lives outside the repo; fixtures for tests)
REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-state.mjs \
  --source=ny --file=/tmp/registry-rebuild/ny-active-corporations.csv \
  --snapshot-date=2026-10-01 --resume

# FL — requires extracted cordataN.txt; use --active-only for active companies
REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-state.mjs \
  --source=fl --dir=/path/to/cordata-extract --active-only --resume

# SEC
SEC_USER_AGENT='NORO Registry (you@example.com)' \
REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-sec-tickers.mjs
```

## Tests

```bash
# Unit (no DB)
node --test tools/noro-registry/import-idempotency.test.mjs

# Include DB idempotency
REGISTRY_DATABASE_URL=postgresql://…@127.0.0.1:5432/noro_registry_test \
  node --test tools/noro-registry/import-idempotency.test.mjs
```

Or: `npm run test:noro-registry-import`

## Migration helpers

| Command | Purpose |
|---|---|
| `npm run registry:reconcile` | Row counts, dups, size (uses `REGISTRY_DATABASE_URL`) |
| `npm run registry:smoke` | Name/id provenance smoke (`NORO_REGISTRY_DATABASE_URL`) |
| `tools/noro-registry/migrate/restore-dump.sh` | `pg_restore` into isolated registry DB |
| `tools/noro-registry/migrate/PRODUCTION_RUNBOOK.md` | Exact Fly steps after spend approval |

See also `reports/noro-data/PRODUCTION_PAID_PATH.md`.

## Florida source

Official portal: https://dos.fl.gov/sunbiz/other-services/data-downloads/quarterly-data/

- SFTP host `sftp.floridados.gov`, path `doc/quarterly/cor/cordata.zip`
- Public credentials are published by FL DOS on that page (do not invent alternatives)
- Automated login from this environment returned **Permission denied** — download via the browser Data Access Portal and place the ZIP/extract locally before import
- Report **active** (`status=A`) counts from the importer, never ZIP byte size as inventory

## Safety

- Disk-space check before large imports (`--skip-disk-check` only for fixtures)
- Checkpoints under `REGISTRY_CHECKPOINT_DIR` (default `/tmp/noro-registry-checkpoints`)
- Upsert on `(jurisdiction, companyNumber)` — re-runs update in place
- Per-run JSON report: processed, upserted, skippedFilter, parseErrors, batchErrors
