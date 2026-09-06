# Stage 3 — API market map

Cycle: 2026-09-06. Sorted by v2 priority. Formula in `src/lib/noro-data/scoring.ts`. Advance threshold: **30** (`PORTFOLIO_POLICY.priorityAdvanceThreshold`, PLACEHOLDER).

Willingness-to-pay evidence outweighs hypothetical free-tier volume. No Stage 13 conversion data exists yet.

| Rank | Candidate | Priority | Demand | Margin | Proof | TTR weeks | Up-risk | Redistrib | WTP | State | Advance? |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | FX reference rates (ECB / Frankfurter) | 46.5 | 6 | 10 | 8 | 1 | 4 | 1 | Y (hosted FX APIs) | internal-beta | yes |
| 2 | IP country lookup (IPinfo Lite) | 38.5 | 7 | 9 | 8 | 1 | 6 | 3 | Y (paid IP APIs); weak for Lite-only | internal-beta | yes |
| 3 | Weather forecast (Open-Meteo) | 37.0 | 8 | 8 | 8 | 3 | 5 | 2 | Y | researching | hold — commercial host not purchased |
| 4 | Clean text from URL (NORO-owned fetch) | 36.0 | 9 | 7 | 9 | 2 | 3 | 6 | Y (Firecrawl $19–$749/mo FACT) | internal-beta | yes |
| 5 | Web search / SERP | 13.5 | 9 | 5 | 7 | 4 | 8 | 9 | Y (Serper/Brave/Bing) | deferred | no — legal |
| 6 | Social public posts | -7.5 | 8 | 6 | 6 | 8 | 9 | 10 | Y (pattern only) | deferred | no — legal |

Axes for each candidate are in `src/lib/noro-data/catalog.ts` (`CANDIDATES`). Tests lock FX at 46.5 so silent reweights fail.

**Triage rule this cycle:** only candidates that (a) score ≥ 30 **and** (b) have a Stage 4 source class A–D **and** (c) are not `NOT CLEARED` become V1. Weather is above threshold but blocked on a paid Open-Meteo subscription (no paid purchase this cycle) or AGPL self-host work, so it stays `researching`.

V1 cap 3–5 endpoints → `fx.latest`, `fx.convert`, `geo.lookup`, `web.extract`, `web.metadata`.
