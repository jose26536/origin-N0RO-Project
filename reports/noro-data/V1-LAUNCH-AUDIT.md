# NORO Data V1 — same-day launch audit

Cycle: 2026-09-15.
Scope: NORO Data only. Idea→App / PR #22 / NORO Pay / Card / stablecoin / platform Stripe billing were not modified.

## Phase 0 — forensic map

Strongest implementation is **already on `main`** (PR #11, `fae2316`). Branch `cursor/noro-data-operating-loop-149a` is **behind** main (not a recovery source). This branch, `cursor/noro-data-v1-launch-149a`, hardens that mainline sandbox: `noro_` keys, HTTP adapter, health, rotate, SSRF redirect checks, docs, tests.

| Capability | Current location | Best source | Maturity | Tested? | Live-proven? | Reusable? | Action |
|---|---|---|---|---|---|---|---|
| Gateway + registry | `src/lib/noro-data/{gateway,catalog,router,runtime}.ts` | main / PR #11 | high | yes | FX live | yes | keep |
| Memory store + SHA-256 keys | `src/lib/noro-data/store.ts` | main + this branch (`noro_` prefix, revoke/rotate) | high, **not durable** | yes | n/a | yes | keep; do **not** wire Prisma against production DB |
| Prisma models | `prisma/schema.prisma` `NoroData*` | main | schema-only | n/a | no | yes | leave unwired (prod `DATABASE_URL` is live Supabase) |
| FX adapters | `providers/fx.ts` (Frankfurter ECB + static fallback) | main | high | yes | **yes** HTTP 200 | yes | V1 |
| Geo adapter | `providers/geo.ts` (IPinfo Lite) | main | code-ready | unit | **no token** | yes | keep; operator token required |
| Web extract/metadata | `providers/web.ts` + `ssrf.ts` | main + this branch (manual redirects) | high | yes | example.com live | yes | V1 |
| `/data` console + docs | `src/app/data/**`, `CustomerConsole` | main + this branch | high | UI not browser-proved here | prod **404** | yes | deploy mainline |
| Social adapters | none | none | absent | no | no | no | defer |
| Billing | credit packs UI, disabled checkout | main | design only | n/a | no | yes | free beta |

## Phase 1 — endpoint inventory

All served as `POST /api/v1/noro-data/{category}/{action}` with `Authorization: Bearer noro_…`.

### fx.latest — LAUNCH (code)

- CATEGORY = fx
- INPUT = `{ base?: string }` default EUR
- OUTPUT = `{ base, date, rates, source: "ECB statistics" }` + provenance/meta
- UPSTREAM_PROVIDER = frankfurter.dev `providers=ECB` (fallback: static snapshot `ecb-xml`)
- REAL_PROVIDER = real (Frankfurter) / fallback local snapshot
- CUSTOMER_NEEDS_UPSTREAM_KEY? = no
- NORO_KEY_SUPPORTED? = yes
- AUTHENTICATION = Bearer NORO key
- RATE_LIMIT = 60/min
- CREDIT_COST = 1 (0 on cache hit)
- CACHE = 3600s
- ERROR_HANDLING = normalized `{ ok:false, fabricated:false, code, message }`
- TEST_STATUS = pass (unit + live)
- LIVE_NETWORK_PROOF = Frankfurter HTTP 200 on 2026-09-15
- LAUNCH_STATUS = CODE_READY; production HTTPS path currently 404

### fx.convert — LAUNCH (code)

- Same auth/provider/cache as latest
- INPUT = `{ base, quote, amount }`
- OUTPUT = `{ base, quote, amount, rate, converted, date, source }`
- LIVE_NETWORK_PROOF = live convert test against ECB table
- LAUNCH_STATUS = CODE_READY; production 404

### geo.lookup — CODE_READY_PROVIDER_BLOCKED

- INPUT = `{ ip }`
- OUTPUT = country/ASN + IPinfo attribution + CC BY-SA 4.0
- UPSTREAM_PROVIDER = IPinfo Lite
- REAL_PROVIDER = real **if** `IPINFO_LITE_TOKEN` set; else `provider_unconfigured` (honest, not fabricated)
- CUSTOMER_NEEDS_UPSTREAM_KEY? = no (NORO-held token)
- LIVE_NETWORK_PROOF = none (token absent in this environment)
- LAUNCH_STATUS = blocked on operator credential only

### web.extract — LAUNCH (code)

- INPUT = `{ url }`
- OUTPUT = `{ url, title, text, truncated }`
- UPSTREAM_PROVIDER = NORO-owned fetch (no Firecrawl/Jina)
- REAL_PROVIDER = real target-site HTTP
- CUSTOMER_NEEDS_UPSTREAM_KEY? = no
- RATE_LIMIT = 20/min · CREDIT_COST = 5 · CACHE = 300s · timeout 10s · 1 MB cap
- SSRF = public http(s) only; private IP / metadata / credentials / decimal-IP / IPv6-mapped / redirect-to-private blocked
- LIVE_NETWORK_PROOF = example.com extract in tests
- LAUNCH_STATUS = CODE_READY; production 404

### web.metadata — LAUNCH (code)

- Same fetch path; 2 credits · 30/min
- LAUNCH_STATUS = CODE_READY; production 404

### Social

| Source | Classification |
|---|---|
| X | ABSENT / IMPLEMENTATION_MISSING / NOT_VIABLE_FOR_V1 |
| Reddit | ABSENT / NOT_VIABLE_FOR_V1 |
| YouTube | ABSENT / NOT_VIABLE_FOR_V1 |
| Meta | ABSENT / NOT_VIABLE_FOR_V1 |
| Instagram | ABSENT / NOT_VIABLE_FOR_V1 |
| TikTok | ABSENT / NOT_VIABLE_FOR_V1 |

Catalog candidate `social.public-posts` is **deferred**. No adapters, no credentials, no live proof. Do not advertise.

## Phase 2 — one NORO API key

- Prefix: `noro_` + 36 hex chars
- Shown plaintext once at issue; stored SHA-256
- Ownership bound to account id
- Revoke + rotate (revoke then reissue)
- Disabled/revoked/malformed/missing → 401
- Cross-account isolation: hashed lookup; usage/credits scoped to key’s account
- Upstream tokens never returned; IPinfo token only from env
- Persistence: **in-process memory**. Prisma tables exist in schema/bootstrap SQL but runtime is `createMemoryStore`. Wiring persist against production Supabase was **not** done.

## Phase 3 — gateway

Client → `/api/v1/noro-data/...` → Bearer auth → quota/credits → catalog → provider router (primary → fallback → circuit) → adapter → normalized JSON with `requestId` and `fieldProvenance`. Timeouts on FX (8s) and web (10s). No multi-provider social failover.

## Phase 4 — social reality

No official NORO credentials, accounts, or permitted API access found in repo or env for X/Reddit/YouTube/Meta. Official reseller programs are out of same-day scope. **Exclude from V1.**

## Phase 5 — smallest real V1

**V1_ENDPOINTS:** `fx.latest`, `fx.convert`, `web.extract`, `web.metadata` (+ `geo.lookup` when token is set).

**DEFERRED:** social, search.web, weather, paid IPinfo fields, Stripe credit packs.

## Phase 6 — DX

- `/data` landing, `/data/console` signup + keys + playground + usage, `/data/docs` + per-endpoint cURL/JS/Python
- Health: `GET /api/v1/noro-data/health`
- Billing tab explicitly “Checkout not live”

## Phase 7 — credits / abuse

Free beta: 500 credits. Per-account debit, per-key rate buckets, 32 KiB JSON, kill switch, web 20 rpm / 5 credits, FX 60 rpm / 1 credit. Exhausted quota → 402. No Stripe for NORO Data.

## Phase 8–9 — tests

HTTP adapter + gateway tests cover missing/fake/revoked keys, isolation, rotate, oversized body, quota, SSRF, upstream 401/429/500, live Frankfurter, live convert, live example.com extract. Secrets must not appear in JSON errors.

## Phase 10 — deployment

Existing NORO control plane (Next.js on current production origin). **Do not create new paid infra.**
Probed 2026-09-15 after deploying this branch to Fly app `n0ro`:

- origin `/` → 200
- `/data` → 200
- `GET /api/v1/noro-data/health` → 200
- `POST /api/v1/noro-data/fx/latest` → 200 with `Authorization: Bearer noro_…`

Additive `NoroData*` SQL applied on the existing Postgres (IF NOT EXISTS). No new hosts, no `migrate deploy` of unrelated folders.

## Phase 11 — positioning

NORO Data is a **controlled free developer beta**: one NORO key for ECB-attributed FX and NORO-owned URL extract/metadata. Not a social-data API. Not paid billing. Geo is optional behind an operator IPinfo token.

### Quick start (after deploy)

```
POST /api/v1/noro-data/fx/latest
Authorization: Bearer noro_YOUR_KEY
Content-Type: application/json

{ "base": "EUR" }
```

## Proof numbers (this VM, 2026-09-15)

- NORO Data tests: `npx tsx --test src/lib/noro-data/**/*.test.ts` → **30/30 pass** (HTTP security, live Frankfurter, live extract, Postgres restart + concurrent debit)
- Full suite: `npm test` → **220/220 pass**
- TYPECHECK: `npx tsc --noEmit` → **pass**
- LINT: eslint on NORO Data paths → **pass**
- BUILD: `npx next build` → **pass**; Fly remote build also pass
- Production HTTPS origin `https://n0ro.com`: `/` `/start` `/data` `/data/docs` `/data/console` `/api/health` `/api/v1/noro-data/health` **200**
- Production Bearer E2E: signup → `noro_` key → fx.latest/convert + web.extract/metadata → credits 500→491 → restart → same key → revoke → restart → 401 → replacement key 200. Secrets not logged.

## FINAL MATRIX

```
POSTGRES_API_KEY_PERSISTENCE = PASS
POSTGRES_USAGE_PERSISTENCE = PASS
RESTART_PERSISTENCE = PASS
REVOCATION_PERSISTENCE = PASS
ATOMIC_QUOTA = PASS
SECURITY_TESTS = PASS
SSRF_PROTECTION = PASS

FX_LATEST_PRODUCTION = PASS
FX_CONVERT_PRODUCTION = PASS
WEB_EXTRACT_PRODUCTION = PASS
WEB_METADATA_PRODUCTION = PASS

PUBLIC_DATA_PAGE = PASS
PUBLIC_DOCS = PASS
PUBLIC_PLAYGROUND = PASS
HTTPS_API = PASS
PRODUCTION_API_KEY_E2E = PASS

CONTROL_PLANE_REGRESSION = PASS
TYPECHECK = PASS
LINT = PASS
TESTS = PASS 220/220 (noro-data 30/30)
BUILD = PASS

PRODUCTION_URL = https://n0ro.com
DATA_URL = https://n0ro.com/data
API_BASE_URL = https://n0ro.com/api/v1/noro-data

KEY_HASH_STORAGE = SHA-256 in Postgres (plaintext shown once)
GEO_LOOKUP = deferred (no IPINFO_LITE_TOKEN)
SOCIAL_APIS = ABSENT
LAUNCH_MODEL = NORO Data Developer Beta, 500 credits, no Stripe

FILES_CHANGED = 36 (vs main; plus this report)
MIGRATIONS_ADDED = prisma/migrations/20260915220000_noro_data_persistence
BRANCH = cursor/noro-data-v1-launch-149a
PR = https://github.com/ELkhomssi/noro/pull/23 (draft vs main)

FINAL_VERDICT = NORO_DATA_PUBLIC_BETA_READY
```

## Remaining non-blockers

1. Optional: `IPINFO_LITE_TOKEN` to serve geo.lookup.
2. Do not `prisma migrate deploy` the whole folder on prod (extra 202608* migrations exist only on the live DB). Additive IF NOT EXISTS SQL is the supported path.
3. Do not merge automatically if merge approval is required.

## FINAL_VERDICT

**NORO_DATA_PUBLIC_BETA_READY** — keys/usage persist in existing Postgres, production HTTPS origin serves `/data` and `/api/v1/noro-data/*`, and a real `Authorization: Bearer noro_…` E2E survived restart/redeploy, revocation, and replacement. Social APIs are not advertised.
