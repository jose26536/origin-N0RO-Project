# NORO Data — Intelligence Network Baseline

Audited 2026-09-16 against this repository (feature branch based on production commercial NORO Data) and live Fly app `n0ro` (`https://n0ro.com`, `https://n0ro.fly.dev`).

This is an implementation audit, not a lawyer sign-off. Secret values are never printed.

## Product target

ACQUIRE → STORE → JOIN → HISTORICAL TRACKING → ANALYZE → RANK → SELL INTELLIGENCE

One NORO account, one `noro_` key, one credit balance, multiple cleared sources, one normalized intelligence layer.

## LIVE_SOURCES

Production HTTPS (Fly `n0ro`) already serving:

- `fx.latest` / `fx.convert` — Frankfurter + ECB statistics (GREEN, historically trackable)
- `web.extract` / `web.metadata` — NORO-owned customer-directed fetch (TTL cache, not a corpus)
- `entity.profile` — Wikidata CC0
- `market.indicator` — World Bank Open Data CC BY 4.0
- `content.search` / `search.multi` — store-first search
- Stripe TEST Checkout + signed webhook credit grant

This loop adds:

- Official ECB 90-day XML as real `ecb-xml` fallback (replaces the 1970 static snapshot in production runtime)
- Append-only intelligence graph (entities, relationships, snapshots, changes, signals, rankings, watchlists)
- Customer intelligence APIs under `/api/v1/noro-data/{trends,entities,companies,topics,watchlists,changes,rankings,search}`

## AVAILABLE_CREDENTIALS_BY_NAME_ONLY

Present in this Cloud Agent environment (names only):

- `DATABASE_URL`
- `FLY_API_TOKEN`
- `IPINFO_LITE_TOKEN`
- `YOUTUBE_API_KEY`
- `STRIPE_SECRET_KEY` (TEST `sk_test_` prefix)
- `STRIPE_WEBHOOK_SECRET`
- `META_APP_ID` / `META_APP_SECRET` (Graph API rejected: Invalid application ID)

Fly production secrets (from prior production audit, names only): `DATABASE_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SESSION_SECRET`, LLM provider keys. Fly did **not** list `YOUTUBE_API_KEY` or `IPINFO_LITE_TOKEN` at last audit.

## BLOCKED_SOURCES

| Source | Status | Reason |
| --- | --- | --- |
| YouTube Data API v3 | LIVE on-demand **if** NORO-owned key is configured; **not** a historical corpus | Developer Policies III.E.4: Non-Authorized stats ≤30 days; derived metrics require audited permission (not held). `historicalTrackingAllowed=false`. |
| IPinfo Lite | CREDENTIAL_BLOCKED on Fly; token present in this VM | Capability remains deferred in catalog until Fly secret is set. Not used as an IP corpus. |
| Meta / Facebook / Instagram / Threads | CREDENTIAL_BLOCKED | Invalid/unusable app id; APP_REVIEW_REQUIRED. |
| TikTok | DEFERRED | No credentials. |
| X | DEFERRED / PAID | No commercially viable credentials. |
| Reddit | DEFERRED | Not acquired. |
| Brave Search / Firecrawl / Jina / Open-Meteo free | NOT CLEARED | Redistribution or non-commercial terms. |

## CURRENT_DATA_RECORD_COUNT

Unknown from this VM: `DATABASE_URL` points at Supabase direct `:5432` which is unreachable here. Production Fly uses a working pooler URL. Prior production launch evidence recorded reusable FX/web/entity/market records in `NoroDataRecord`. Intelligence snapshot tables are **new** (count starts at 0 until bootstrap/ingest).

## CURRENT_ENTITY_COUNT

0 before bootstrap. After ECB 90d ingest: currencies + EUR pairs + topic + ECB company/website (on the order of tens of entities, not a fabricated million-record moat).

## CURRENT_SNAPSHOT_COUNT

0 before bootstrap. ECB 90-day XML contains 64 provider dates (retrieved 2026-09-16). Each date × quoted currencies is an append-only observation. World Bank years are additional observations when `market.indicator` is acquired.

## Do not regress

Password auth, hashed `noro_` keys, SSRF, Stripe TEST, FX/web/entity/market LIVE surfaces, store-first origins (`STORE_HIT` / `REFRESH` / `UPSTREAM` / `DERIVED` / `SEARCH`), fail-closed operator console, one customer key, YouTube TTL policy.
