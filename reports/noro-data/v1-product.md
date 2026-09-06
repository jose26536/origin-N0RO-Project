# Stage 9 — V1 spec and contract

Cycle: 2026-09-06.
**Product Owner gate:** human sign-off is **outstanding**. Implementation is sandbox/`internal-beta` only. Not marketed as paid. Not Stage 13.

Cap: 5 endpoints.

## User stories

1. As a developer I can convert EUR→USD with an ECB-attributed daily rate without scraping ECB myself.
2. As a developer I can look up the country of an IP for fraud/localization, with IPinfo attribution.
3. As a developer I can turn a public URL I am allowed to fetch into clean text or metadata, without receiving NORO’s upstream keys (there are none for this path).

## Endpoints

All: `POST /api/v1/noro-data/{category}/{action}`  
SDK: `noro.data.{category}.{action}(input)`  
Auth: Bearer sandbox key  
On total failure: HTTP 4xx/423 JSON `{ ok: false, fabricated: false, code, message }` — never a plausible fake payload.

### `fx.latest`

- Input: `{ base?: string }` default EUR
- Response data: `{ base, date, rates, source: "ECB statistics" }` all `raw`
- Primary: frankfurter-ecb (`providers=ECB`)
- Fallback: static ECB snapshot (tests); live XML parser is backlog
- Cache 3600s · freshness SLA 86400s · 1 credit · 60 rpm
- Failure: `upstream_failure` / `providers_down`

### `fx.convert`

- Input: `{ base, quote, amount }`
- Response: `{ base, quote, amount, rate, converted, date, source }` all `raw`
- Same providers/cache/credits as latest
- Arithmetic is NORO-derived from unmodified rates (still `raw` rate; `converted` is a product of raw rate × input, labeled `raw` because it is not AI-inferred)

### `geo.lookup`

- Input: `{ ip }`
- Response: `{ ip, country, countryCode, continent, asn, asName, attribution, license }` all `raw`
- Primary: ipinfo-lite · no fallback this cycle
- Unconfigured token → `provider_unconfigured` (honest, not fabricated geo)
- 1 credit · cache 86400s · CC BY-SA + attribution required

### `web.extract`

- Input: `{ url }`
- Response: `{ url, title, text, truncated }` all `raw`
- Primary: noro-fetch · no fallback
- 5 credits · cache 300s · 20 rpm · 10s timeout · 1 MB cap · SSRF blocked
- Does not bypass auth/CAPTCHA

### `web.metadata`

- Same fetch path; `{ url, title, description, ogTitle, ogDescription, canonical }`
- 2 credits · 30 rpm

## Selling price / COGS

See catalog and [unit-economics.md](./unit-economics.md). List prices are ASSUMPTION.

## Out of spec

Search, social, weather, Firecrawl/Jina resale, paid IPinfo fields, loginwalled sites.

## Sign-off

| Role | Status |
|---|---|
| Product Owner | Pending human |
| Legal | Agent `CLEARED` / `CLEARED WITH CONDITIONS` as in source-map — not counsel |
| Build Lead | Sandbox implemented against this spec |
