# Stage 2 — Signal backlog

Cycle: 2026-09-06. Column `WTP` = evidence of repeat willingness-to-pay (Y/N + source).

| ID | Signal | Source (retrieved 2026-09-06) | WTP | Suggested capability | State |
|---|---|---|---|---|---|
| S1 | Developers pay monthly for URL→LLM-text APIs | Firecrawl pricing: Hobby $19 / Standard $99 / Growth $399 / Scale $749 per month; 1,000 free credits/mo. https://www.firecrawl.dev/pricing | Y — Firecrawl paid plans + pay-as-you-go increments | web.extract | internal-beta (NORO-owned fetch, not a Firecrawl wrap) |
| S2 | Firecrawl ToS forbid selling/distributing the service | https://www.firecrawl.dev/terms-of-service § restrictions on sell/distribute; partner program is the only OEM path https://docs.firecrawl.dev/partner-integration | n/a (legal veto on wrapping) | wrap-firecrawl | deferred |
| S3 | Jina Reader is usage-billed; competitive use of API output prohibited per third-party digest | https://apio.sh/apis/jina-search (secondary). Primary ToS URL 404 on fetch this cycle. | Y — token packs | wrap-jina | deferred until primary ToS captured |
| S4 | Official search APIs are expensive; unofficial SERP APIs are cheaper and paid | HN 2025-05: Bing ~$15/1k, Brave paid, Serper ~$1–2/1k, Bright Data SERP ~$1.50/1k. https://news.ycombinator.com/item?id=43921074 | Y | search.web | deferred — Brave ToS forbid redistribute/resell of search results |
| S5 | Brave Search API ToS: no redistributing/reselling search results; no replacing the API | https://api-dashboard.search.brave.com/app/documentation/general/terms-of-service | n/a (legal veto) | wrap-brave | deferred |
| S6 | Developers still pay for hosted FX APIs despite ECB being free | Fixer / exchangerate.host / Open Exchange Rates commercial plans (industry roundup). ECB reuse is free with attribution: https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html . Frankfurter commercial-use FAQ: https://frankfurter.dev/ | Y (for hosted DX) / N (for the raw series) | fx.latest, fx.convert | internal-beta |
| S7 | IP geo is a RapidAPI staple; IPinfo Lite is CC BY-SA 4.0 and product-usable with attribution | https://ipinfo.io/lite FAQ “Can I use IPinfo Lite data within a product?” | Y for city/privacy (paid IPinfo, **not cleared**); weak WTP for country-only Lite | geo.lookup | internal-beta (Lite only) |
| S8 | Weather APIs convert; Open-Meteo free host is non-commercial | https://open-meteo.com/en/terms ; https://open-meteo.com/en/pricing . USD list prices **not published** on the pricing page this cycle. | Y | weather.forecast | researching |
| S9 | Social scraping has WTP and high legal risk | Pattern source only. Platform ToS typically forbid scraping/resale. HN “Hard Economics of Selling Web Data” https://news.ycombinator.com/item?id=37842904 | Y | social.* | deferred |
| S10 | SEO demand proxy | Guides of the form “extract clean text from a URL in Python” match Firecrawl/Jina query space. Not a keyword-volume FACT (no Search Console). | ASSUMPTION | web.extract content | feeds Stage 11 |
| S11 | App Factory generated apps often need FX, geo, URL fetch | In-repo compiler patterns (`Payments`, `Integrations`) — qualitative, not usage logs. Usage logs of unsupported external APIs: **UNVERIFIED** (no production Data telemetry yet). | N (internal) | fx, geo, web | dogfood path |

Support tickets this cycle: 0 (product not live).
