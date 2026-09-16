# NORO Data — CURRENT_STATE

Audited 2026-09-16 against production `n0ro.com` (Fly app `n0ro`) and this repository.

This is an implementation audit, not a lawyer sign-off.

## Product

- Public site: https://n0ro.com/data
- Auth: one account, password session (`noro_data_sid`), API keys `noro_` hashed SHA-256
- Credits: 500 on signup; prepaid Stripe TEST packs $9 / $49 / $299
- Architecture: Next.js App Router + Prisma 6 + Postgres store-first gateway

## Proven LIVE (production HTTPS)

| Endpoint | Upstream | Evidence |
| --- | --- | --- |
| `POST /api/v1/noro-data/fx/latest` | Frankfurter/ECB | REFRESH then STORE_HIT |
| `POST /api/v1/noro-data/fx/convert` | derived from stored FX table | DERIVED / STORE_HIT |
| `POST /api/v1/noro-data/web/extract` | NORO-owned fetch + SSRF | real example.com |
| `POST /api/v1/noro-data/web/metadata` | same | real example.com |
| `POST /api/v1/noro-data/entity/profile` | Wikidata CC0 | REFRESH then STORE_HIT |
| `POST /api/v1/noro-data/market/indicator` | World Bank CC BY 4.0 | REFRESH then STORE_HIT |

Stripe TEST Checkout + signed webhook credit grant: proven on this deployment. Live Stripe keys are refused.

## Implemented, not LIVE

YouTube Data API v3 provider, store-first TTL cache (YouTube Developer Policies III.E.4, max 30 days), quota unit tracking, `content.video`, `content.search?sources=youtube`.

Production health: `youtube.credential = MISSING`. Calls return `provider_unconfigured`. Customers are not asked for a Google key.

Fly secrets **do not** include `YOUTUBE_API_KEY` or `YOUTUBE_DATA_API_KEY`. `GEMINI_API_KEY` is present and **must not** be reused for YouTube.

## Credentials on Fly (names only)

Present: `DATABASE_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SESSION_SECRET`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `HF_TOKEN`, Cloudflare, Supabase, Fly tokens.

Absent: `YOUTUBE_API_KEY`, `YOUTUBE_DATA_API_KEY`, `IPINFO_LITE_TOKEN`, any `META_*` / `FACEBOOK_*` / `INSTAGRAM_*` / `THREADS_*` / `REDDIT_*` / `TWITTER_*` / `X_*` / `TIKTOK_*`.

## Store / schema

Postgres models: Account, ApiKey, Ledger, Usage, Ticket, KillSwitch, RateWindow, Record (canonicalKey unique), Acquisition, ProviderEvent (`quotaUnits`), RefreshLock, Payment, WebhookEvent.

Store-first path: getFresh → singleFlight → provider → put if `canPersistProvider`. Origins: STORE_HIT, REFRESH, UPSTREAM, DERIVED, SEARCH.

Atomic debit already uses `UPDATE … WHERE creditBalance >= credits RETURNING` inside `$transaction`. Concurrent overspend of the **debit** is prevented. Concurrent **upstream** calls can still occur before debit — cost-safety reserve must move in front of acquisition.

## Gaps vs this commercialization loop

Addressed in this loop: SourceRegistry, reserve→settle holds, `/api/v1/search` + aliases, cost-safety gate, paid-sim, operator alerts, unified envelope.

Still blocked for YouTube LIVE: NORO-owned `YOUTUBE_API_KEY` / `YOUTUBE_DATA_API_KEY` is not on Fly. Meta remains CREDENTIAL_BLOCKED. TikTok/X/Reddit remain deferred.


## Do not regress

Password auth, hashed keys, SSRF, Stripe TEST, FX/web/entity/market LIVE surfaces, fail-closed operator console, one `noro_` customer key.
