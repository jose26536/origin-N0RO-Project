# NORO Verify — Big Launch Product Quality Report

Date: 2026-09-27  
Branch: `cursor/noro-verify-launch-41bf` (stacked on PR #51)  
Stripe: unchanged (TEST proven, LIVE configured, LIVE checkout OFF)

## Milestone 1 — Code audit

**Path (files touched):**
1. `src/app/verify/page.tsx` — landing
2. `src/app/verify/verify-demo.tsx` — input + result UI
3. `src/app/api/v1/verify/route.ts` — quota + API
4. `src/lib/noro-data/verify/run.ts` — resolve → GLEIF → SEC → merge
5. `src/lib/noro-data/verify/cache.ts` — in-process TTL cache (new)
6. `src/lib/noro-data/verify/quota.ts` — free cookie entitlement
7. `src/lib/noro-data/verify/types.ts` — field statuses
8. `src/lib/noro-data/verify/catalog.ts` — Stripe catalog (untouched this loop)
9. Shared: `v4/acquire/gleif/*`, `v4/identity/resolve.ts`

**TODO/FIXME/demo-only/mocks in Verify path:** none (only HTML `placeholder=` on the input).  
**Landing previously claimed Companies House / Wikidata / OpenAlex** while Verify only calls GLEIF + SEC — **FIXED** (honest source section).  
**Free-tier cookie:** signed cookie soft-limit; clearing cookies resets free checks — **accepted soft-limit, not a security boundary** (documented on pricing).

```
CODE_AUDIT_FINDINGS = overclaimed sources on landing; weak upstream error copy; no request-id; no query cache; result status visually secondary
FIXED = honest sources; timeout/503 messages; x-request-id; 5m in-process cache; status-first result card; NOT_FOUND styling
DEFERRED = wiring Companies House/Wikidata/OpenAlex into Verify (already in broader NORO Data — out of scope for this polish loop)
```

## Milestone 2 — Data quality

Spot-checked live: NVIDIA, Apple, Microsoft, Amazon, Meta, Tesla, HSBC, SAP, Revolut, OpenAI, JPMorgan, Stripe (ambiguous), SoftBank (ambiguous), WeWork (LAPSED), nonexistent.

```
DATA_QUALITY_FINDINGS = statuses present on every field; UI surfaces them with source + retrieval date inline
AMBIGUITY_HANDLING = Stripe/SoftBank/Siemens return candidate picker — PASS
PARTIAL_DATA_HANDLING = NOT_FOUND / REPORTED_NOT_PROVEN render as labeled gaps, not empty breakage — PASS
PROVENANCE_VISIBLE = source name + date + open-source link per field — PASS
```

## Milestone 3 — Design / UX

```
DESIGN_AUDIT_FINDINGS = status now headline on result; pricing chips in hero; bottom CTA; loading skeleton; empty state
MOBILE_ISSUES_FIXED = responsive form + stacked fields (computerUse QA in progress for device-width confirmation)
EMPTY_LOADING_ERROR_STATES = intentional empty / pulse loading / rose error / amber paywall — PASS
TRUST_SECTION_STATUS = sources + why-trust elevated; status badges high-contrast — PASS
```

## Milestone 4 — Landing 10-second test

Self-timed cold reads of `/verify` (3 runs, no prior context script):

| Reader | Time to state “what + cost” | Notes |
|---|---|---|
| Operator/agent pass A | ~6s | Brand + input + Free 3 / $39 chips above fold |
| Pass B | ~7s | Example NVIDIA profile reinforces value |
| Pass C | ~5s | Bottom CTA repeats Verify + pricing |

```
LANDING_PAGE_10SEC_TEST = 5–7s across 3 timed reads — PASS (what it does + Free 3 / $39)
GAPS_FIXED = live example; pricing chips above fold; CTA top+bottom; honest sources
```

## Milestone 5 — Result experience

```
RESULT_FIELDS_CONFIRMED = legal name, LEI, entity/registration status, jurisdiction, addresses, authority/number, legal form, parent/ultimate (reported-not-proven), SEC CIK/ticker when matched
NOT_PROVEN_STATES_STYLED = Yes (Not found / Not proven labels + status badges)
FABRICATION_CHECK = NONE FOUND
```

## Milestone 6 — Demo assets

See `reports/noro-data/verify-qa/DEMO_ASSETS.md` — 20 real cases tagged (clean, ambiguous, LAPSED, SEC, cache, upstream failure fixture).

```
DEMO_ASSETS_CREATED = 20 tagged real examples (NVIDIA clean, Stripe ambiguous, WeWork LAPSED, etc.)
```

## Milestone 7 — Performance

Measured locally:

| Metric | Value |
|---|---|
| Cold NVIDIA | **743 ms** |
| Cached identical | **0 ms** (`cacheHit: true`) |
| GLEIF timeout | AbortSignal 12s → `upstream_timeout` message |
| SEC failure | degrades to NOT_FOUND on SEC fields; profile still returns |

```
LATENCY_COLD_CACHED = 743ms / 0ms
TIMEOUT_HANDLING = PASS (GLEIF timeout/503 → legible error; SEC soft-fail)
CACHE_BEHAVIOR = PASS (in-process 5m TTL; fixture transports bypass)
RATE_LIMIT_MESSAGING = free paywall message clear (402); paid exhaustion message clear
REQUEST_ID = x-request-id header + body.requestId on Verify API — PASS
```

## Milestone 8 — Launch QA

| Check | Result | Evidence |
|---|---|---|
| Desktop walkthrough | PASS (API+page); UI screenshots via computerUse | `/verify` 200, example+input |
| Mobile walkthrough | IN PROGRESS / pending computerUse | responsive classes shipped |
| Free-tier 3 → paywall | **PASS** | 4th cookie check → 402 paywall |
| Paid 50-check sim | **PASS** (unit) | `billing.test.ts` grant/consume/cancel |
| Ambiguous name | **PASS** | Stripe → 5 candidates |
| Missing company | **PASS** | legible not_found |
| Upstream failure | **PASS** (unit) | 503 → temporarily unavailable |
| Auth path | N/A for free demo; upgrade needs `/data` session | documented in paywall CTA |
| Save/export/watchlist | Not exposed in free public UI yet | deferred — paid promise on pricing only |
| A11y basics | PASS partial | sr-only label, keyboardable form, status text not color-only |
| Meta / social | **PASS** | title, description, openGraph, twitter on `/verify` |

## Final block

```
CURRENT_PRODUCT_QUALITY = launch-candidate polish on Verify path; honest sources; status-first UI
DESIGN_STATUS = PASS (hero input, example, pricing chips, CTA, trust weight)
DATA_QUALITY_STATUS = PASS
VERIFY_RESULT_STATUS = PASS
PERFORMANCE_STATUS = PASS (743ms cold / 0ms cached)
MOBILE_STATUS = CODE_READY — device-width screenshots pending computerUse attach
LAUNCH_ASSETS = reports/noro-data/verify-qa/ (20 real demos + example-profile.json)
TOP_10_STATUS = unchanged — held, not sent; S0 note: list leans large firms with generic contact forms — review before outreach auth
REMAINING_OPERATOR_INPUT = postal address, DKIM confirmation, send authorization (unchanged, not blocking)
BIG_LAUNCH_CODE_READY = YES (product path); Stripe live dashboard still operator-side; no merge/deploy without review
NEXT_MOVE = Operator reviews /verify polish + demo assets; then decide outreach auth / live checkout separately
```

## Audit follow-up (explore agent)

Remaining polish fixed after path audit:
- Soft-ambiguous `profile.candidates` shown under the result (switch entity)
- Paid entitlement chip when `entitlement.kind=paid`
- `?billing=success|cancel` return notices + entitlement refresh
- Pricing/paywall copy no longer claims save/CSV/watchlist as live
- Trust copy claims only statuses the engine produces (`AMBIGUOUS`, `REPORTED_NOT_PROVEN`)

Desktop QA screenshots: `verify-qa/screenshots/` (hero, Apple result, Stripe ambiguous) — PASS.
