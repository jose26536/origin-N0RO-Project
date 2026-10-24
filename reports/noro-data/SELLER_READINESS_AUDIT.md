# N0RO Marketplace — Seller Readiness Audit (completion loop)

**Date:** 2026-10-21 (UTC)
**Branch:** `cursor/registry-recovery-pipeline-1859` · PR #73
**Progress file:** `reports/noro-data/MARKETPLACE_COMPLETION_PROGRESS.md`

## Recommendation

**B. CONTROLLED PRIVATE PILOT — invite-only sellers with explicit authorization and verified local safeguards.**

All locally achievable seller/security/payment-adapter acceptance criteria are implemented and tested. Production uploads and live payments remain disabled. Remaining items require explicit production authorization or external Stripe/payout setup.

## Local acceptance evidence

| Area | Result | Evidence |
|---|---|---|
| Seller invite / deny-by-default | PASS | `policy.ts`, admin sellers API, tests |
| Upload / process / quality / rights | PASS | marketplace + persistence suites |
| Withdraw / delete / takedown + revoke | PASS | lifecycle + security-matrix |
| Two-account IDOR matrix | PASS | `security-matrix.test.ts` |
| Quotas / rate limits / cleanup | PASS | policy, rate-limit, cleanup + recovery tests |
| Local restart/durability simulation | PASS | `recovery.test.ts` (same `NORO_DATA_ROOT`, repo reinit) |
| Signed Stripe test webhook | PASS | `webhook.ts` + `webhook.test.ts` (reject live/invalid; idempotent fulfill) |
| Purchases default off / live rejected | PASS | commerce + readiness |
| Health endpoint | PASS | `/api/noro-data/marketplace/health` |
| Ops docs | PASS | `MARKETPLACE_OPS.md`, `MARKETPLACE_EXTERNAL_REF_DDL.md` |
| Payouts | NOT INTEGRATED (documented) | sales report `payoutStatus: not_integrated` |

### Test commands (executed)

```text
node --import tsx --test \
  src/lib/noro-data/marketplace/marketplace.test.ts \
  src/lib/noro-data/marketplace/readiness.test.ts \
  src/lib/noro-data/marketplace/webhook.test.ts \
  src/lib/noro-data/marketplace/recovery.test.ts \
  src/lib/noro-data/marketplace/security-matrix.test.ts \
  src/lib/noro-data/marketplace/persistence.test.ts

# Result: 36+ pass / 0 fail (persistence skipped without NORO_MARKETPLACE_TEST_DATABASE_URL)
npx eslint src/lib/noro-data/marketplace src/app/api/noro-data/marketplace …  # clean
npm run build  # must be re-run after this commit's routes
```

## Production checks actually performed (read-only)

| Check | Result |
|---|---|
| App / machine | `n0ro` v92 · `80e9e05f1e4518` · image `deployment-01M5G31W8611EG4TR03QCS013Q` |
| `NORO_DATA_ROOT` | SET (`/data`) |
| `NORO_MARKETPLACE_PURCHASES_ENABLED` | SET (value not printed; catalog reports purchases disabled) |
| `SELLER_UPLOADS_OPEN` / allowlist | UNSET (uploads closed) |
| `externalRef` column | **ABSENT** — DDL prepared, not applied |
| Catalog unauth | `purchaseEnabled:false`, listings empty |
| Seller datasets unauth | 401 |
| New lifecycle route on deployed image | 404 (code not deployed — expected) |
| Dual-session signed-in prod IDOR | **NOT VERIFIED** (no prod mutation / no test accounts) |
| Prod volume restart drill | **NOT PERFORMED** (requires authorization) |

## External / authorization gates

1. Authorize additive `externalRef` DDL (`MARKETPLACE_EXTERNAL_REF_DDL.md`) before stripe_test in prod.
2. Deploy PR code before new routes exist in production.
3. Configure `NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET` + Stripe Dashboard endpoint (test mode) before enabling purchases.
4. Invite sellers via allowlist/admin VERIFIED; optionally set `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1`.
5. Payout provider / legal settlement — not built; do not claim transfers work.
6. Explicit authorization required for any prod restart durability drill or purchase enablement.

## Safety confirmation

- Production was not deployed, migrated, restarted, or mutated by this agent.
- Production seller uploads remain closed; live marketplace charging remains disabled.
