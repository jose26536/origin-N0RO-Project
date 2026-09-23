# NORO Data — Real Production Path Status

Recorded 2026-09-23. Branch: `cursor/noro-data-closed-beta-readiness-41bf` (PR #49).

## Stage 1 — Merge/deploy gap

| Item | Finding |
|---|---|
| `main` SHA | `ac4a115` |
| Production | Fly `n0ro` v36 `deployment-01M2XKF0864675SJMECF20ZSHB` (2026-09-19) |
| PR #48 | Draft; base=`cursor/noro-v4-smartlead-41bf` — **unsafe to merge to main** (pulls full Loop E stack + E2 probe extras) |
| PR #49 | Draft; base=`main` — request-id + contact proofs; **extended** with durable `/unsubscribe` |

**Path chosen:** minimal mainline unsubscribe + request-id correlation on PR #49. Do **not** merge stacked #48.

## Stage 2 — Unsubscribe (this PR)

- `GET /unsubscribe` page
- Opaque HMAC tokens (`unsub_*.sig`)
- Prisma `NoroDataSuppression` + `NoroDataUnsubscribeToken` + additive migration (picked up by `apply-noro-data-sql.js`)
- Memory fallback for unit tests
- Pre-send gate `assertNotSuppressedForSend`
- Tests: valid / idempotent / invalid / tampered / cross-tenant / expired / presend / migration

## Stages 3–10 — status

| Stage | Status | Blocker if any |
|---|---|---|
| 3 Observability | CODE+TESTED in PR; needs deploy | Deploy |
| 4 Brain | OFF_PROD on main | Stacked v4 not on main; needs dedicated Brain PR, not #48 |
| 5 Leads | Commercial path CODE+TESTED; live auth-deny | Authenticated key for PRODUCTION_PROVEN |
| 6 Real contact | Paid keys present on Fly | **Explicit paid-call authorization** required for REAL_CONTACT_PROVEN |
| 7 Tenant isolation live | CODE_TESTED | Second production key / operator |
| 8 Billing live | TEST only by design | **Explicit live-money authorization** |
| 9 Auth E2E | Historical only | Real `noro_` key |
| 10 Outreach seed | Blocked | Unsub live + postal + content + explicit seed auth |

## Operator walls (cannot auto-complete)

1. Merge PR #49 to `main` (or approve Fly deploy of this branch)
2. Confirm `/unsubscribe` non-404 after deploy
3. Real postal address (never invent)
4. Explicit seed-send authorization
5. Explicit paid enrich authorization (if required)
6. Explicit live Stripe authorization
7. Second tenant key for live isolation proof
8. Production `noro_` key for authenticated E2E

## Deploy attempt (2026-09-23)

- Pre-deploy: Fly `n0ro` v36 `deployment-01M2XKF0864675SJMECF20ZSHB`
- Command: `fly deploy -a n0ro --remote-only`
- Result: **FAILED** — Fly account overdue invoices (HTTP 403 depot builder)
- Production unchanged; `/unsubscribe` still **404**
- Rollback target (unchanged): v36 / same image

**Operator wall:** clear Fly billing / payment method, then merge+deploy PR #49 (or `fly deploy` this branch).

## Authenticated production E2E (2026-09-23, CURRENT)

Using freshly signed-up production accounts (probe emails). No paid `confirmPaid`. No Smartlead. No Stripe live.

| Call | Result |
|---|---|
| `POST /fx/latest` | **200** REFRESH, credits charged |
| `POST /companies/search` q=microsoft | **200** STORE_HIT, provenance present |
| `POST /leads/search` | **200** store join (companies+people) |
| `POST /contacts/enrich` without confirmPaid | **200** `confirmRequired=true`, **0 credits**, no provider call |
| `POST /ask` | **200** intelligence path |
| Bad key | **401** unauthorized |
| Watchlist: tenant A create, tenant B list | **A ok, B n=0** — LIVE tenant isolation |

Request-id correlation: client sent UUID; **body still `req_*`** (PR #49 not deployed). Middleware echoed client `x-request-id` header separately.

Owned corpus live health: `people: 0`, `contacts: 0` → **REAL_CONTACT_PROVEN remains NO** without paid enrich authorization.

