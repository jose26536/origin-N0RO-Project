# NORO — path to paid production (execution status)

**Date:** 2026-10-21  
**Branch:** `cursor/registry-recovery-pipeline-1859` · PR #73  
**Rule:** No unapproved spend/deploy/secret changes. Payments stay test-mode.

---

## 1. Where the already-tested national dataset actually is

| Asset | Location | Size / count | Health |
|---|---|---|---|
| **Authoritative local DB** | `postgresql://noro_registry@127.0.0.1:5432/noro_registry_test` | **4,310,431** rows · **4,894 MB** | Healthy: 0 duplicate keys; indexes present; search returns provenance |
| Source breakdown | `us_ny` 4,302,406 · `us_sec` 8,025 · `us_fl` **0** | — | FL not in this DB |
| Compressed dump (this session) | `/tmp/registry-rebuild/dumps/noro_registry_test_ny_sec_20261021.dump` | **276 MB** | SHA-256 `beb443c9…6274` |
| Source files (already on disk) | `/tmp/registry-rebuild/ny-active-corporations.csv` (819 MB), `company_tickers.json` | — | Not re-downloaded |
| Historical 8.1M dump | Prior agent artifacts (see recovery report) | ~638 MB dump | **Not on this VM** |

**No rebuild performed.** Import idempotency tests re-run: **7/7 pass**.

## 2. Is the complete 8.1M corpus available and healthy?

**No.** Available healthy corpus = **4.31M (NY+SEC)**. Historical 8.1M required FL (~3.82M active) which is absent here. Do not claim 8.1M live.

**Commercial launch does not require waiting for FL:** NY Open NY + SEC are cleared for engineering/commercial API use under their published terms; FL stays out of the default licence allowlist.

## 3. Gap: local DB → live production search

| Step | Status |
|---|---|
| Local Postgres with searchable rows | **Done** |
| Local Company Data + Verify bridge smoke | **Done** (Microsoft/Apple provenance) |
| Import tooling + reconcile/smoke/restore scripts | **Done** (`tools/noro-registry/migrate/`) |
| Prod volume capacity (10 GB → ≥40 GB) | **Blocked — needs your spend approval** |
| Prod registry Postgres + restore dump | **Blocked — needs approval** |
| `NORO_REGISTRY_DATABASE_URL` on Fly | **Unset** (verified via `fly secrets list`) |
| App deploy with registry secret | **Not run** |
| Authenticated prod search returning registry rows | **Not possible until above** |
| Live Stripe / dataset purchase | **Intentionally off** |

Prod blockers re-verified: volume still **10 GB**; app `shared-cpu-2x:2048MB` v92; no `NORO_REGISTRY_*` secrets; Company Data auth works (fake key → 401).

## 4. Minimum infrastructure + full monthly cost

**Reuse:** existing Fly app `n0ro` (v92), Stripe secrets, product `DATABASE_URL`, OAuth, API key console.

### MVP (ship NY+SEC search now)

| Item | Option A — sidecar on app (recommended MVP) | Option B — Fly Managed Postgres |
|---|---|---|
| Compute | Scale RAM 2 GB → 4 GB ≈ **$33/mo** (was ~$13) | Keep app ~**$13–15** + MPG Basic **$38** |
| Storage | Volume 40 GB × $0.15 = **$6** | MPG storage ~20 GB × $0.28 ≈ **$5.60** |
| Backups | Snapshots ~$0.08/GB ≈ **$2–4** | MPG backup overhead ≈ **$5–10** |
| Network | Internal / loopback **$0** | Private Flycast **$0** + minor egress |
| **Est. total** | **~$40–45/mo** | **~$60–70/mo** |
| **Incremental vs today** | **~$25–30/mo** | **~$45–55/mo** |

Later FL (~+3.8M / ~+5 GB DB): grow volume toward **80 GB** (+$6) or MPG storage — still within Option A/B envelopes (**~$50–100/mo** all-in), not a $6 storage-only fiction.

## 5. Completed this turn + tests

| Work | Result |
|---|---|
| Verified existing DB (no rebuild) | 4,310,431 · FL=0 · dups=0 |
| Created transfer dump | 276 MB `-Fc` + sha256 |
| `npm run test:noro-registry-import` | **7/7 pass** |
| Local registry search + Verify bridge | Pass (provenance) |
| Opt-in private Fly URL gate | Code + tests |
| Default commercial licence allowlist (NY+SEC) | Code + tests |
| Migration reconcile / smoke / restore / runbook | Added |
| Commercial path tests (auth, usage, purchase off, live Stripe off) | Added |
| API docs customer path | Updated `docs/noro-data/COMPANY_DATA_API.md` |

## 6. Exact approval needed (single smallest decision)

**Approve Option A MVP spend (~$25–30/mo incremental): extend `n0ro_data` to 40 GB + scale memory to 4096 MB, then authorize setting `NORO_REGISTRY_DATABASE_URL` and one deploy.**

Reply with: **`APPROVE OPTION A MVP`** (or `APPROVE OPTION B MPG` with budget).  
That unlocks restore → secret → deploy → live authenticated search of **4.31M cleared** records.

Optional later: FL dump/portal file + counsel + volume grow; live Stripe (`NORO_STRIPE_LIVE_CHECKOUT_ENABLED`); dataset purchase enablement.

## 7. Can customers use Verify / are real payments enabled?

| Capability | Today in production |
|---|---|
| Verify API (`POST /api/v1/verify`) | Requires sign-in + trial/quota; GLEIF/SEC path works; **US registry enrichment off** until registry URL set |
| Company Data search | Auth works; **503/unavailable for registry** until secret + DB |
| Real (live) Stripe charges | **No** — live checkout flag must stay off until you authorize |
| Marketplace / dataset purchase | **Disabled** (`NORO_MARKETPLACE_PURCHASES_ENABLED=0`, `livePayments: false`) |
| National registry “live” claim | **No** — not searchable in production yet |

---

**Objective alignment:** Engineering is ready to attach the **existing** 4.31M cleared corpus to production the moment you approve Option A (or B). No further audit loops required for that MVP.
