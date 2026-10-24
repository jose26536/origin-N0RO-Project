# Marketplace production runbook (prepare only — do not execute without A4)

**Release candidate:** `marketplace-rc1` @ `bcb5db4`  
**Production app (existing):** Fly `n0ro` · region `lhr` · volume `n0ro_data` → `/data`  
**Status:** PREPARED. Execution requires **A4** (deploy) and **A2-P** (DDL) recorded in `LAUNCH_APPROVALS.md`.

## Preconditions checklist

- [ ] Stage 1 PASS on staging (routes, E2E, IDOR, restart)
- [ ] A2-P APPROVED for production `externalRef` DDL
- [ ] A4 APPROVED for production deploy of `bcb5db4` / `marketplace-rc1`
- [ ] A5 cohort list ready if seller uploads will open (separate step)
- [ ] Rollback owner named and available
- [ ] `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN` remains `0` unless A5 says otherwise
- [ ] `NORO_MARKETPLACE_PURCHASES_ENABLED` remains `0` unless A6 says otherwise

## Rollout order

### 1. DDL (only with A2-P)

Source: `prisma/migrations/20261021230000_marketplace_purchase_external_ref/migration.sql`

```sql
-- Additive, nullable
ALTER TABLE "NoroDataMarketplacePurchaseIntent"
  ADD COLUMN IF NOT EXISTS "externalRef" TEXT;
CREATE INDEX IF NOT EXISTS "NoroDataMarketplacePurchaseIntent_externalRef_idx"
  ON "NoroDataMarketplacePurchaseIntent"("externalRef");
```

Rollback (staging-tested first):

```sql
DROP INDEX IF EXISTS "NoroDataMarketplacePurchaseIntent_externalRef_idx";
ALTER TABLE "NoroDataMarketplacePurchaseIntent" DROP COLUMN IF EXISTS "externalRef";
```

Verify: `\d "NoroDataMarketplacePurchaseIntent"` → column present, nullable.

### 2. Deploy (only with A4)

```bash
# Confirm RC
git rev-parse HEAD   # must be bcb5db4 / marketplace-rc1
fly deploy -a n0ro --image-label marketplace-rc1
# Or approved CI deploy path for this repo
```

Do **not** restart machines for “recovery drills” unless A10 is recorded.

### 3. Post-deploy read-only checks

```bash
curl -sS https://<prod-host>/api/noro-data/marketplace/health
# Expect: purchasesEnabled false, sellerUploadsOpen false (unless A5), durableStore prisma,
#         storageRootExists true, blockers empty or documented

# Route presence (expect non-404 JSON/auth responses, not Next 404 HTML)
for p in \
  /api/noro-data/marketplace/health \
  /api/noro-data/marketplace/catalog \
  /api/noro-data/marketplace/checkout/webhook \
  /api/noro-data/marketplace/datasets/x/download/grant \
  /api/noro-data/marketplace/datasets/x/download/redeem
  do echo "== $p"; curl -sS -o /dev/null -w "%{http_code}\n" "https://<prod-host>$p"; done
```

Label all results **PRODUCTION** evidence in `LAUNCH_PROGRESS.md`.

### 4. Pilot seller gate (only with A5)

```bash
fly secrets set -a n0ro NORO_MARKETPLACE_SELLER_ALLOWLIST="acc_id_1,acc_id_2"
# Keep NORO_MARKETPLACE_SELLER_UPLOADS_OPEN unset/0 unless A5 explicitly opens general uploads
```

Verify a non-allowlisted account receives `seller_not_approved` / forbidden on create/import.

## Rollback

1. Pause flags immediately (see `OPERATIONS_RUNBOOK.md`): purchases off, uploads off, clear allowlist if needed.
2. Redeploy previous known-good image for `n0ro`.
3. DDL rollback only if the new column is unused and A2-P rollback is authorized (prefer leave nullable column).
4. Preserve audit rows and uploaded pilot files — do not delete to “clean up.”

## Explicit non-goals

- No live Stripe (A7)
- No payouts (A8)
- No production restart drill without A10
- No public seller open without A5
