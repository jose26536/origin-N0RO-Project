# Marketplace `externalRef` additive DDL (authorization required)

## Evidence (read-only production inspect, 2026-10-21)

Fly app `n0ro` / machine `80e9e05f1e4518`:
`NoroDataMarketplacePurchaseIntent` columns did **not** include `externalRef`.

## Prepared SQL (local repo)

File: `prisma/migrations/20261021230000_marketplace_purchase_external_ref/migration.sql`

```sql
ALTER TABLE "NoroDataMarketplacePurchaseIntent"
  ADD COLUMN IF NOT EXISTS "externalRef" TEXT;

CREATE INDEX IF NOT EXISTS "NoroDataMarketplacePurchaseIntent_externalRef_idx"
  ON "NoroDataMarketplacePurchaseIntent"("externalRef");
```

Also duplicated in the base marketplace migration for fresh local applies.

## Apply procedure (NOT executed by agents)

1. Explicit human authorization.
2. Backup / snapshot production Postgres.
3. Run the additive SQL via the approved ops path (`apply-noro-data-sql.js` or equivalent).
4. Verify column exists with information_schema (read-only).
5. Keep `NORO_MARKETPLACE_PURCHASES_ENABLED=0` until checkout is intentionally enabled.

## Explicit non-actions

- Do not run this against production from an agent session without approval.
- Do not expose Postgres publicly.
- Do not enable live marketplace charges as part of DDL.