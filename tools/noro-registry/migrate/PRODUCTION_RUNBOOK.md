# Production registry migration runbook (execute only after approval)

**Do not run these commands until the operator approves spend + architecture.**  
Preserves product `DATABASE_URL`. Never expose Postgres on the public internet.

## Verified local artifact (already created — do not rebuild)

| Item | Value |
|---|---|
| Live scratch DB | `postgresql://noro_registry@127.0.0.1:5432/noro_registry_test` |
| Rows | **4,310,431** (NY 4,302,406 + SEC 8,025). **FL = 0** |
| DB size | **4,894 MB** |
| Dump | `/tmp/registry-rebuild/dumps/noro_registry_test_ny_sec_20261021.dump` (**276 MB** `-Fc`) |
| SHA-256 | `beb443c9e6b608d24e97889099fe98e699672019d440724730e89e580fef6274` |
| Import tests | `npm run test:noro-registry-import` → 7/7 pass |

This is **not** the historical 8.1M corpus (FL missing). It **is** the tested, cleared-licence path for paid API launch (NY Open NY + SEC).

## Recommended MVP architecture (approve one)

### Option A — Sidecar Postgres on `n0ro` (keeps loopback; reuses app)

1. Resize volume `n0ro_data` **10 → 40 GB** (NY+SEC needs ~5 GB + WAL/indexes; 40 GB leaves FL headroom later).
2. Scale app memory **2048 → 4096 MB** (Postgres + Next on same Machine).
3. Install/run Postgres on `/data/registry` bound to `127.0.0.1` only.
4. Restore dump → set secret `NORO_REGISTRY_DATABASE_URL=postgresql://…@127.0.0.1:5432/noro_registry`.
5. Do **not** set `NORO_REGISTRY_ALLOW_PRIVATE_NETWORK`.

### Option B — Fly Managed Postgres (private)

1. Create MPG in same org/region (`lhr`), private only.
2. Restore dump over Flycast/`.internal`.
3. Set `NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1` and `NORO_REGISTRY_DATABASE_URL=postgresql://…@….flycast:5432/…`.
4. Keep app Machine as-is (or slight RAM bump).

## Exact env vars (production)

```bash
# Required for searchable Company Data + Verify registry enrichment
NORO_REGISTRY_DATABASE_URL=postgresql://USER:PASS@127.0.0.1:5432/noro_registry

# Default commercial filter (omit to use built-in NY+SEC allowlist)
# NORO_REGISTRY_PUBLIC_LICENCE_IDS=us-ny-open-ny,us-sec-edgar-public

# Only for Option B:
# NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1

# Keep OFF until you explicitly authorize live card charges:
# NORO_STRIPE_LIVE_CHECKOUT_ENABLED=false   (or unset)
# NORO_MARKETPLACE_PURCHASES_ENABLED=0
# Company Data livePayments remains false in code (COMPANY_DATA_PRICING_DRAFT)
```

## Deploy sequence (after approval)

```bash
# 0) Confirm current prod healthy
flyctl status -a n0ro
curl -sS https://n0ro.fly.dev/api/noro-data/public-metrics | head -c 200

# 1) Capacity (Option A example — COSTS MONEY)
flyctl volumes extend vol_4qlmo03jmpllnp8r --size 40 -a n0ro
flyctl scale memory 4096 -a n0ro

# 2) Provision registry Postgres on volume (operator-specific install) → restore
#    TARGET_URL=… DUMP=/path/to/noro_registry_test_ny_sec_20261021.dump \
#      ./tools/noro-registry/migrate/restore-dump.sh
#    REGISTRY_DATABASE_URL=$TARGET_URL node tools/noro-registry/migrate/reconcile.mjs
#    NORO_REGISTRY_DATABASE_URL=$TARGET_URL node tools/noro-registry/migrate/smoke-search.mjs

# 3) Set secret (does not enable purchases)
flyctl secrets set -a n0ro \
  NORO_REGISTRY_DATABASE_URL='postgresql://…@127.0.0.1:5432/noro_registry'

# 4) Deploy app build that includes registry URL private-network gate + licence filter
flyctl deploy -a n0ro

# 5) Smoke (authenticated):
#    curl -sS 'https://n0ro.fly.dev/api/v1/company-data/companies?q=microsoft' \
#      -H "Authorization: Bearer $NORO_API_KEY"
```

## Rollback

```bash
# Immediate: detach registry from app (search returns 503; product DB untouched)
flyctl secrets unset NORO_REGISTRY_DATABASE_URL -a n0ro
# Optional: flyctl secrets unset NORO_REGISTRY_ALLOW_PRIVATE_NETWORK -a n0ro

# Do NOT drop product schemas. Registry DB can be stopped/destroyed independently.
```

## Post-deploy reconciliation gates

| Gate | Pass criteria |
|---|---|
| `reconcile.mjs` | `duplicate_keys=0`; NY≈4.30M; SEC≈8k |
| `smoke-search.mjs` | Microsoft/name search returns `licenceId` + `snapshotDate` + `sourceUrl` |
| Auth | Missing key → 401; valid key + trial → 200 |
| Purchases | Dataset purchase still `403 purchase_disabled`; Stripe live flag unchanged |
| Landing | Do not publish 8.1M; report production search count only |

## Monitoring / backups

- Volume snapshots (Option A) or MPG automatic backups (Option B).
- Alert on registry 503 rate and disk `bavail` on `/data`.
- Weekly `reconcile.mjs` via ops cron (read-only).
