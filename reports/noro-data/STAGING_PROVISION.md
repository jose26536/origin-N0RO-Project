# Staging environment provision plan (blocked on A3)

**Evidence class:** plan only until A3 APPROVED.

## Current state (PRODUCTION read-only, 2026-10-22)

`fly apps list` shows production app **`n0ro`** (deployed). No dedicated marketplace staging app. Suspended apps (`zone-*-staging`, generated `noro-*`) are unrelated and must not be reused for marketplace data.

## Recommended staging shape (for approver)

| Item | Recommendation |
|---|---|
| Fly app name | `n0ro-mp-staging` |
| Region | `lhr` (match prod) |
| Volume | Separate volume e.g. `n0ro_mp_staging_data` → `/data` |
| Database | Separate Postgres (not production). Apply A2-S DDL here only |
| Image | Build from `marketplace-rc1` / `bcb5db4` |
| Secrets | Distinct Stripe **test** webhook secret (A1); purchases/uploads default off |
| Data | Synthetic fixtures only — never clone production marketplace uploads |

## Provision commands (do not run until A3)

```bash
fly apps create n0ro-mp-staging
fly volumes create n0ro_mp_staging_data --app n0ro-mp-staging --region lhr --size 10
# Attach Postgres / set DATABASE_URL via approved method
fly secrets set -a n0ro-mp-staging \
  NORO_DATA_ROOT=/data \
  NORO_MARKETPLACE_PURCHASES_ENABLED=0 \
  NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=0
fly deploy -a n0ro-mp-staging --config fly.staging.toml   # create config when A3 granted
```

## After provision

1. Apply A2-S migration; verify `externalRef` nullable.
2. Configure A1 Stripe test webhook → `https://<staging-host>/api/noro-data/marketplace/checkout/webhook`.
3. Run section 8 script against staging HTTP (promote `launch-e2e.test.ts` patterns to HTTP client).
4. Restart staging machine; compare synthetic fixture checksums.
5. Append STAGING evidence to `LAUNCH_PROGRESS.md`.
