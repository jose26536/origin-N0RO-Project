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
Probed 2026-09-15:

- origin `/` → 200
- `/data` → **404**
- `GET /api/v1/noro-data/health` → **404**
- `POST /api/v1/noro-data/fx/latest` → **404**

Production has not shipped the NORO Data routes from main. Same-day public HTTPS API requires an **operator deploy of this branch/main**. No production DB writes, no `db push`, no new hosts.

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

- NORO Data tests: `npx tsx --test src/lib/noro-data/**/*.test.ts` → **24/24 pass** (includes live Frankfurter + live example.com extract)
- TYPECHECK: `npx tsc --noEmit` → **pass** after removing duplicate dead code in `src/lib/actions/project.ts` (pre-existing parse error on main that blocked `next build`; no Idea→App behavior change)
- LINT: eslint on NORO Data paths → **pass**
- BUILD: `npx next build` → **pass**; routes include `/data`, `/data/docs`, `/api/v1/noro-data/health`, `/api/v1/noro-data/[category]/[action]`
- Local production server `next start :3100`: `/data` 200, health 200, HTTP E2E signup → `noro_` key → live FX + web extract → usage increment → revoke 401 → reissue/rotate works. Logs contained no API key.
- Public origin: `/` 200; `/data` and `/api/v1/noro-data/*` **404** (not deployed)

## FINAL MATRIX

```
NORO_DATA_BASELINE = main PR #11 sandbox (fae2316); this branch hardens it
TYPECHECK = PASS
LINT = PASS (noro-data paths)
TESTS = PASS 24/24 noro-data
BUILD = PASS (next build)

DEVELOPER_AUTH = cookie console + Bearer API
NORO_API_KEY = noro_ + 36 hex; shown once
KEY_HASH_STORAGE = SHA-256 (memory store)
KEY_REVOCATION = yes (revoke + rotate)
KEY_ISOLATION = yes

GATEWAY = yes
ENDPOINT_REGISTRY = catalog CAPABILITIES
PROVIDER_ROUTING = primary → fallback → circuit
NORMALIZED_RESPONSES = yes (fieldProvenance, fabricated:false)
USAGE_ACCOUNTING = per-account + per-key events
RATE_LIMITING = per-key per-endpoint rpm
CREDITS_QUOTA = 500 free beta; 402 when exhausted

FX_LATEST = LIVE (Frankfurter/ECB)
FX_CONVERT = LIVE
GEO_LOOKUP = CODE_READY_PROVIDER_BLOCKED (no IPINFO_LITE_TOKEN)
WEB_EXTRACT = LIVE (example.com)
WEB_METADATA = LIVE (example.com)

X_API = ABSENT / NOT_VIABLE_FOR_V1
REDDIT_API = ABSENT / NOT_VIABLE_FOR_V1
YOUTUBE_API = ABSENT / NOT_VIABLE_FOR_V1
META_API = ABSENT / NOT_VIABLE_FOR_V1
OTHER_SOCIAL_APIS = ABSENT

REAL_UPSTREAM_CALLS = yes (Frankfurter + example.com)
HTTP_E2E = yes (local next start)
SECURITY_TESTS = yes
SSRF_PROTECTION = yes (private IP, schemes, credentials, redirects, IPv6-mapped)

DEVELOPER_CONSOLE = /data/console
DOCS = /data/docs + per-endpoint
PLAYGROUND = console tab
CURL_EXAMPLE = yes
JS_EXAMPLE = yes
PYTHON_EXAMPLE = yes

DEPLOYMENT = existing Next control plane; public origin not updated
HTTPS_API = production paths 404; local 200
PUBLIC_DATA_PAGE = production 404; local 200
PRODUCTION_API_KEY_E2E = NO (needs operator deploy)

V1_ENDPOINTS = fx.latest, fx.convert, web.extract, web.metadata
DEFERRED_ENDPOINTS = geo.lookup until token; X/Reddit/YouTube/Meta/Instagram/TikTok; search; weather
PROVIDER_BLOCKERS = IPINFO_LITE_TOKEN; social provider accounts; production deploy

FILES_CHANGED = noro-data gateway/docs/tests + incidental project.ts parse fix
MIGRATIONS_ADDED = none (Prisma models already on main; not wired)
COMMITS_CREATED = this branch
BRANCH = cursor/noro-data-v1-launch-149a
PR = draft vs main (this loop)

LAUNCH_MODEL = controlled FREE BETA (500 credits, no Stripe)
LAUNCH_URL = not public until operator deploys /data
FINAL_VERDICT = PARTIAL
```

## Operator blockers (non-code)

1. Production deploy of `/data` + `/api/v1/noro-data/*` (current live origin 404s those paths).
2. Optional: `IPINFO_LITE_TOKEN` for geo.lookup.
3. Optional: Prisma persist approval on a **non-production** database — do not migrate prod from this agent.

## FINAL_VERDICT

**PARTIAL** — honest V1 code, tests, live FX + web extract, one-key auth, docs, production **build**, and **local** HTTPS-equivalent HTTP E2E are proven. Public HTTPS Data API and production API-key E2E are **not** true until an operator deploys. Social is deferred, not a launch blocker.
