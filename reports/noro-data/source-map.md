# Stages 4–5 — Source map and legal clearance

Cycle: 2026-09-06. Every ToS/pricing claim below has a retrieval date. Agent review is **not** a lawyer sign-off.

Classes: A Official API · B Licensed third-party · C NORO-owned connector · D Public-open data · E Not-safe.

## V1 sources

### FX — Frankfurter (hosted) + ECB statistics (data)

| Field | Value |
|---|---|
| Class | D |
| Accessible | yes |
| Commercially redistributable | yes, with attribution, unmodified statistics |
| Primary | https://api.frankfurter.dev/v2/rates?providers=ECB — **v2 returns a JSON array of `{date,base,quote,rate}` rows** (live fetch 2026-09-06), not a `{rates:{}}` map. Parser in `providers/fx.ts` handles both. |
| Fallback | ECB published XML/CSV (not implemented as a live parser this cycle; static snapshot used in tests) |
| Pricing | $0. Frankfurter FAQ “Is the API free for commercial use? Yes.” Retrieved 2026-09-06 from https://frankfurter.dev/ . Self-host MIT. |
| Rate limits | No quotas; anti-abuse rate limiting. High volume: cache or self-host. |
| Retention | Daily reference rates; freshness SLA 86400s |
| Cost 1K / 100K / 1M req | ASSUMPTION NORO infra only: ~$0.01 / $0.10 / $1.00 if uncached; near-zero when cached 1h |
| Legal | **CLEARED** |
| Citation | ECB/ESCB reuse policy, retrieved 2026-09-06: https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html — free reuse if source quoted (e.g. “Source: ECB statistics.”) and statistics including metadata are not modified. Third-party data inside ESCB releases is excluded. |
| Conditions | Always emit `source: "ECB statistics"`. Do not modify rates. Not a live trading feed. |

### IP country — IPinfo Lite

| Field | Value |
|---|---|
| Class | D (Lite dataset license) / A (Lite API) |
| Accessible | yes if `IPINFO_LITE_TOKEN` is set; otherwise provider returns `provider_unconfigured` |
| Commercially redistributable | yes **for Lite only**, CC BY-SA 4.0 |
| Pricing | Lite API: unlimited, free, no credit card. Retrieved 2026-09-06 https://ipinfo.io/lite |
| Paid IPinfo city/privacy/company | **NOT CLEARED** — ToS: selling/reselling content prohibited without written OEM consent. https://ipinfo.io/terms-of-service retrieved 2026-09-06 |
| Legal | **CLEARED WITH CONDITIONS** |
| Conditions | Attribution (“IP address data is powered by IPinfo”). Share-alike on Lite-derived output. Do not mix paid IPinfo fields into this endpoint. Token is optional env, never shipped to clients. |

### Web extract / metadata — NORO-owned customer-directed fetch

| Field | Value |
|---|---|
| Class | C |
| Accessible | yes (caller-supplied public URL) |
| Commercially redistributable | **no** — we sell a fetch/extract *service*, not a right to the page’s content |
| Pricing | NORO compute + egress. ASSUMPTION $0.0002–$0.0004/call |
| Legal | **CLEARED WITH CONDITIONS** (agent) |
| Conditions | Customer supplies the URL. No auth, cookies, CAPTCHA bypass, or private-IP/SSRF. No loginwalled/social targets as a product. Cache TTL 300s. Robots/ToS of the *target* still bind the customer. |
| Rejected upstreams | Firecrawl wrap: **NOT CLEARED** (sell/distribute restrictions; partner key required) https://www.firecrawl.dev/terms-of-service and https://docs.firecrawl.dev/partner-integration retrieved 2026-09-06. Jina wrap: **NOT CLEARED** this cycle (primary ToS URL 404; secondary sources warn competitive use of API output is prohibited). |

## Explicitly not in V1

| Source | Class | Legal | Why |
|---|---|---|---|
| Brave Search API | A | **NOT CLEARED** | “redistribute, resell, or sublicense the Search Results” forbidden. https://api-dashboard.search.brave.com/app/documentation/general/terms-of-service retrieved 2026-09-06 |
| Unofficial Google SERP scrapers | E | **NOT CLEARED** | Target ToS + scraping. WTP is real (Serper, Bright Data) and irrelevant. |
| Open-Meteo **free** host | D data / non-commercial SaaS | **NOT CLEARED** for paid NORO use | Free API is non-commercial. https://open-meteo.com/en/terms retrieved 2026-09-06. Data itself is CC BY 4.0. Commercial path = paid customer-api.open-meteo.com (USD prices **not listed** on https://open-meteo.com/en/pricing this cycle) or AGPL self-host. |
| Social platforms | E | **NOT CLEARED** | No exceptions for revenue pressure. |

Gate: at least one A–D source — **passed** (ECB D, IPinfo Lite D, NORO fetch C).
