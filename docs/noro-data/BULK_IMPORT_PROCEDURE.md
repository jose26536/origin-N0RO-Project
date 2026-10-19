# Non-production registry bulk-import procedure

**Scope:** scratch / staging Postgres only.  
**Does not:** enable `NORO_VERIFY_UK_REGISTRY`, touch Supabase production, or deploy.

## Prerequisites

1. Postgres 14+ with `pg_trgm`.
2. Apply migrations:
   - `prisma/migrations/20261016000000_noro_registry_company`
   - `prisma/migrations/20261017170000_noro_registry_multi_source`
3. `ALTER DATABASE <db> SET pg_trgm.similarity_threshold = 0.6;`
4. Env:
   ```bash
   export REGISTRY_DATABASE_URL='postgresql://…scratch…'   # required
   # Do NOT set DATABASE_URL unless REGISTRY_ALLOW_DATABASE_URL=1
   export REGISTRY_CHECKPOINT_DIR=/tmp/noro-registry-checkpoints
   export SEC_USER_AGENT='NORO Registry Importer (contact@example.com)'
   unset NORO_VERIFY_UK_REGISTRY   # must stay OFF
   ```
5. Disk budget (verified 2026-10-17 downloads):

| Artifact | Size |
|---|---|
| SEC `company_tickers.json` | ~0.8 MB |
| CH part1 ZIP | ~70 MB → CSV ~400 MB |
| CH one-file ZIP (full) | ~494 MB → CSV ~1.5–2.5 GB (estimate) |
| Scratch DB after 100k UK + 8k US | **186 MB** measured |
| Full UK (~5M) DB+indexes | **estimate 4–9 GB** (extrapolated from 170 MB / 100k); **do not load until approved** |

## Exact source URLs and checksums (measured 2026-10-17)

| Source | URL | Checksum / provenance |
|---|---|---|
| SEC tickers | https://www.sec.gov/files/company_tickers.json | SHA-256 `bbffa40adbea620bba590da9a193ea14b21bfc04992f102549a2688d4e7d32df` · 799 264 bytes · **10 443** ticker entries → **8 029** unique CIKs |
| CH part1 ZIP | https://download.companieshouse.gov.uk/BasicCompanyData-2026-10-01-part1_7.zip | SHA-256 `7249da9c557f3d381b7b86f6f3284fd33fe84441e957a86df7612c2ca3286d89` · ~70 MB |
| CH part1 CSV | (inside ZIP) `BasicCompanyData-2026-10-01-part1_7.csv` | SHA-256 `01ea8b90b4bdd40f40173b8db97c950f6532ddb7b06916ce90b9c21110ae0493` · **849 999** data rows |
| CH one-file ZIP | https://download.companieshouse.gov.uk/BasicCompanyDataAsOneFile-2026-10-01.zip | Content-Length `493990184` · Last-Modified `Wed, 07 Oct 2026 08:10:36 GMT` · ETag `908d1000ae88a7ab3d6f9109ce4f425f-59` · **full SHA-256 not computed** (download deferred pending capacity approval) |
| CH index page | https://download.companieshouse.gov.uk/en_output.html | Parts 1–7 also listed |

> Note: CSV SHA above was recorded during import; if you re-download, re-hash before trusting resume checkpoints.

## Download steps

```bash
DATA=/tmp/noro-registry-data
mkdir -p "$DATA" "$REGISTRY_CHECKPOINT_DIR"

curl -fsSL -A "$SEC_USER_AGENT" \
  -o "$DATA/company_tickers.json" \
  https://www.sec.gov/files/company_tickers.json
sha256sum "$DATA/company_tickers.json"

# Representative UK source (part1). Full one-file only after approval.
curl -fsSL -o "$DATA/BasicCompanyData-2026-10-01-part1_7.zip" \
  https://download.companieshouse.gov.uk/BasicCompanyData-2026-10-01-part1_7.zip
sha256sum "$DATA/BasicCompanyData-2026-10-01-part1_7.zip"
```

## Import (batching, checkpoints, retries, idempotency)

### US SEC (full — small)

```bash
node scripts/registry/import-us-sec-tickers.mjs \
  --file="$DATA/company_tickers.json" \
  --batch-size=200
# dry-run first: add --dry-run
```

- Dedupes share-class tickers to **one row per CIK** (stores `tickers[]` in `facts`).
- Upserts on `(jurisdiction, companyNumber)`; safe to re-run.
- Retries each batch up to 3 times with backoff.
- Checkpoint: `$REGISTRY_CHECKPOINT_DIR/us-sec-tickers.json` (sha256, counts, ms).

### UK CH (representative or full)

```bash
# Parse-only validation of an entire part:
node scripts/registry/import-uk-ch-basic.mjs \
  --zip="$DATA/BasicCompanyData-2026-10-01-part1_7.zip" \
  --snapshot-date=2026-10-01 --dry-run

# Representative load (100k) — used for measured metrics:
node scripts/registry/import-uk-ch-basic.mjs \
  --csv=/path/to/BasicCompanyData-2026-10-01-part1_7.csv \
  --snapshot-date=2026-10-01 \
  --limit=100000 --batch-size=200 --checkpoint-every=25000

# Resume after interrupt (same source sha256 required):
node scripts/registry/import-uk-ch-basic.mjs ... --resume

# Full part1 (~850k) or full one-file (~5M): omit --limit ONLY after capacity approval
```

- Batched multi-row `INSERT … ON CONFLICT DO UPDATE` (companies + previous names).
- Checkpoints every N rows with `processed`, `upserted`, `parseErrors`, `batchErrors`, `sha256`.
- `--resume` skips already-processed row counts when checksum matches.
- Idempotent re-import does not inflate row counts (unique on jurisdiction+number).

## Row counts & error reporting

Importer stdout / checkpoint JSON fields:

| Field | Meaning |
|---|---|
| `processed` | Valid company rows seen in the source |
| `upserted` | Rows sent to DB in this run |
| `prevNames` | Previous-name rows upserted |
| `parseErrors` | Malformed / unmappable lines |
| `batchErrors` | Transient DB errors (retried) |
| `sha256` | Source file digest |
| `rows_per_s` | Throughput |
| `rss_mb_delta` | Process RSS growth |

Verify in SQL:

```sql
SELECT "country","sourceCode",count(*) FROM "NoroRegistryCompany" GROUP BY 1,2;
SELECT count(*) FROM "NoroRegistryPreviousName";
SELECT pg_size_pretty(pg_database_size(current_database()));
```

## Rollback

```bash
# Multi-source columns only:
psql "$REGISTRY_DATABASE_URL" -f prisma/migrations/20261017170000_noro_registry_multi_source/down.sql

# Full registry wipe (scratch only):
psql "$REGISTRY_DATABASE_URL" -f prisma/migrations/20261016000000_noro_registry_company/down.sql
```

Or truncate without dropping schema:

```sql
TRUNCATE "NoroRegistryPreviousName", "NoroRegistryCompany";
```

## Measured representative run (scratch `noro_registry_test`, 2026-10-17)

| Step | Result |
|---|---|
| UK dry-run part1 | **849 999** rows parsed, 0 errors, ~15.5 s, ~55k rows/s |
| SEC import | **8 029** unique CIKs upserted, 0 batch errors, ~0.44 s |
| UK import `--limit=100000` | **100 000** companies + **9 325** previous names, ~7.1 s, ~14k rows/s |
| UK re-import same 100k | Idempotent; still 100 000 GB rows |
| DB size | **186 MB** total (company table 170 MB incl. indexes) |
| Number lookup | ~7 ms |
| CIK lookup | ~14 ms |
| Fuzzy name (`%`) | ~10–12 ms |
| Previous-name join | ~0.05–0.5 ms |
| Flag | `NORO_VERIFY_UK_REGISTRY` **unset** |

## Full UK load — gated

Do **not** import the full one-file (~5M / estimated 4–9 GB) until:

1. Target environment capacity and cost are confirmed.
2. Explicit human approval is given.

## Flags

Importers never set `NORO_VERIFY_UK_REGISTRY`. Product SQL remains disabled until separately approved.
