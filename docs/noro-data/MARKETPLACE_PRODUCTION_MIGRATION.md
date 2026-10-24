# Marketplace production migration procedure (do not run yet)

**Status:** Document only. This PR does **not** apply marketplace DDL to production.

## Boot safety before DDL is applied

`scripts/noro-start.sh` runs `apply-noro-data-sql.js --check-only`. Marketplace models are in `schema.prisma` but tables may be absent until ops applies this migration.

**Behavior:** `NoroDataMarketplace*` fields are **not** required at boot until either:

- `NoroDataMarketplaceProfile` already exists in the database, or
- `NORO_MARKETPLACE_SCHEMA_REQUIRED=1` is set

This allows merging the feature without bricking production. After DDL is applied, set `NORO_MARKETPLACE_SCHEMA_REQUIRED=1` (recommended) or rely on table presence so checks stay fail-closed.

## Preconditions

1. PR #66 reviewed and approved for merge when ready.
2. Backup / snapshot of the production Postgres database.
3. Confirm Fly volume `n0ro_data` is mounted at `/data` and `NORO_DATA_ROOT=/data` (see `fly.toml`).
4. Confirm `DATABASE_URL` points at production Postgres (never log the URL).
5. Confirm marketplace code fail-closed behavior: production refuses in-memory store unless `NORO_MARKETPLACE_ALLOW_MEMORY=1` (break-glass only).

## Apply (future ops window)

```bash
# On a reviewed ops host with production DATABASE_URL set (never commit the URL):
node --import tsx scripts/apply-noro-data-sql.js
# Prefer applying only after verifying the marketplace migration file in prisma/migrations/
# against a staging clone first.
```

Marketplace migration: `prisma/migrations/20261019233000_noro_data_marketplace/migration.sql`

Properties:

- Additive `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`
- Idempotent FK `DO $$ … EXCEPTION WHEN duplicate_object` blocks
- No `DROP`, `TRUNCATE`, or column-destructive alters

## Verify after apply

```bash
node --import tsx scripts/apply-noro-data-sql.js --check-only
# Confirm NoroDataMarketplace* tables exist and app /api/health remains healthy.
```

Smoke (non-destructive): authenticated seller can create a draft; admin queue loads; catalog returns only `PUBLISHED`.

## Rollback considerations

- Tables are additive. Rollback is **not** automatic reverse-migrate.
- If a release must be undone before data accumulates: stop routing traffic to marketplace UI/API; leave tables in place (safe orphans) or, only with explicit approval, `DROP TABLE` marketplace tables in reverse FK order after a fresh backup.
- File blobs under `/data/marketplace/` are independent of SQL rollback; deleting them is a separate, irreversible ops action.

## Explicit non-actions for this PR

- Do not run the above against production from this agent/session.
- Do not enable live Stripe.
- Do not merge solely because local tests pass.
