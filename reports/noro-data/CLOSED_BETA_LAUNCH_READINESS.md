# NORO Data — Closed Beta Launch Readiness

Recorded 2026-09-23 against production origin `https://n0ro.com` and repo `main` + branch
`cursor/noro-data-closed-beta-readiness-41bf`.

This is an evidence map, not a public launch authorization.

## Mission target (5–10 invited users)

| Capability | Status | Proof level |
|---|---|---|
| AUTH | Production session + hashed `noro_` keys | PRODUCTION_PROVEN (historical + live 401 gates) |
| OWNED_DATA | ~10k companies; FX/web/entity/market LIVE in health | PRODUCTION_PROVEN (corpus); REAL_USER_PROVEN partial |
| BRAIN (v4) | Flag-default OFF; not on `main` production path | CODE_EXISTS on stacked PRs only — OFF_PROD |
| LEADS | Commercial `leads.search` store-join; auth-gated live | CODE_EXISTS + TESTED; LIVE auth-deny proven |
| INTELLIGENCE | Trends/ask/entities etc. live auth-gated | LIVE deny + HISTORICAL success |
| CONTACTS | Store-first; enrich requires `confirmPaid`; no bulk dump | CODE_EXISTS + TESTED (no paid call); REAL_CONTACT_PROVEN **NO** |
| OUTREACH / Smartlead | Stacked Loop E; seed send blocked | LIVE_PROVIDER_PROVEN (sender list only); send **BLOCKED** |
| UNSUBSCRIBE | PR #48 not merged to main; `/unsubscribe` **404** | CODE_EXISTS on PR #48; PRODUCTION_PROVEN **NO** |
| BILLING | Stripe TEST only; live keys refused | CODE + UNIT + PROD_REPORT TEST |
| TENANT_ISOLATION | Key→accountId; cross-tenant tests | CODE_TESTED; live two-key IDOR not re-proven |
| OBSERVABILITY | Middleware + gateway request-id **correlated** (this branch) | CODE + TESTED; deploy required for prod |
| CLOSED_BETA | Invite-only TEST money possible; public launch **NO** | CONDITIONAL |

## Stage results (this loop)

### CONTACT_DATA_PRODUCTION_READINESS

**WHAT_YOU_FOUND**
- Mainline contact path is commercial `people.search` / `people.enrich` / `contacts.enrich` / `leads.search` (Apollo/Coresignal clients).
- Governed v4 fixture contacts + Smartlead live on stacked branches only — **not** on production `main`.
- Paid enrich is customer-funded (`confirmPaid`); without it, no provider call.
- No durable governed contact corpus on production; `REAL_CONTACT_PROVEN` for prospect emails = **NO**.
- Apollo/Coresignal: CODE_EXISTS + mocked tests; **no paid calls** in this loop.

**WHAT_YOU_CHANGED**
- Added `contact-readiness.test.ts` proving catalog honesty + no paid call without `confirmPaid` + unauthorized fail-closed.

**PROOF**
- Targeted tests PASS (see CI/local).
- Live: `POST /api/v1/noro-data/leads/search` without key → 401 (prior probe).

**PRODUCTION_STATUS** — Contact enrich available only with key + `confirmPaid` + credits; not closed-beta “governed outreach contacts.”

**LAUNCH_BLOCKERS_REMAINING**
- No production-proven real prospect contact dataset.
- v4 governed contacts / suppression / unsub not deployed.

**NEEDS_OPERATOR_INPUT** — YES for paid provider live enrich proof (explicit authorization). Independent stages continued.

### BILLING_ENTITLEMENTS_PRODUCTION_SAFETY

**WHAT_YOU_FOUND**
- Live Stripe keys refused in code; `billing.live=false` on prod health.
- Payment idempotency via unique Stripe event/PI ids.
- `NORO_ENTITLEMENTS_V2_ENABLED` must stay OFF (in-memory if enabled).
- Open signup grants 500 credits — invite-only recommended for beta.

**WHAT_YOU_CHANGED** — none (audit only; no secret/live-money changes).

**PROOF** — CODE + UNIT; health `billing.mode=test`.

**PRODUCTION_STATUS** — TEST-money CONDITIONAL PASS; live money FAIL.

**NEEDS_OPERATOR_INPUT** — YES for webhook Dashboard confirmation + invite policy. Not blocking other stages.

### PRODUCTION_END_TO_END_DATA_FLOW

**WHAT_YOU_FOUND**
- Live: health 200, public-metrics 200, `/data` 200, missing key 401, operator 403, catalog 200.
- Authenticated 200 FX/web success: HISTORICAL (2026-09-16), not re-run (needs customer key).
- v4 brain/smartlead/unsubscribe: 404 / OFF_PROD.

**WHAT_YOU_CHANGED** — none beyond observability correlation below.

**NEEDS_OPERATOR_INPUT** — YES for authenticated re-proof with a beta key. Safe public probes done.

### TENANT_ISOLATION_AND_OBSERVABILITY

**WHAT_YOU_FOUND**
- App-level isolation solid in tests; no Postgres RLS.
- Observability gap: middleware UUID ≠ gateway `req_*` (fixed in this branch).

**WHAT_YOU_CHANGED**
- `resolveRequestId` + gateway/intelligence/`v1-route` honor `x-request-id` and echo it on JSON responses.
- Tests in `request-id.test.ts`.

**PROOF** — unit/integration tests PASS. **Prod still on old image until this branch deploys.**

**NEEDS_OPERATOR_INPUT** — NO for the code fix; YES for production deploy approval of this PR.

### CLOSED_BETA_READINESS

| Item | Ready? |
|---|---|
| Invite 5–10 users on TEST billing | CONDITIONAL YES (invite-only; webhook configured) |
| Public paid launch | NO |
| Outreach / seed email | NO — unsub 404 + postal missing + PR #48 not on main |
| Governed contact outreach | NO |
| Useful owned/FX/intelligence beta | YES for invited users with keys |

## Operator-only walls (cannot auto-progress)

1. **Postal address** — never invent; required before any seed send.
2. **PR #48 → main + prod deploy** — unsub live non-404 (stacked ancestry vs main previously blocked blind merge).
3. **Explicit seed-send authorization** after content review.
4. **Paid Apollo/Coresignal live enrich** — needs explicit spend approval.
5. **Authenticated prod E2E re-proof** — needs a real `noro_` key / operator session.
6. **Deploy this observability PR** — needs merge/deploy approval.

## Email / Smartlead (unchanged this loop)

SMARTLEAD_PROSPECT_SEND = BLOCKED  
ONE_SEED_SEND = BLOCKED  
REAL_PROSPECT_SENDS = 0  
S3 = DENIED  

## Final gate

**CLOSED_BETA_READY_FOR_5_10_INVITED_USERS** = CONDITIONAL  
(data/intelligence/TEST billing path usable; outreach + governed contacts + live unsub **not** ready)

**PUBLIC_LAUNCH** = STOP / DENIED

NO_SAFE_INDEPENDENT_NEXT_MOVE = TRUE  
(remaining work is merge/deploy approval, postal, seed authorization, paid-provider authorization, or authenticated key-held re-proof)
