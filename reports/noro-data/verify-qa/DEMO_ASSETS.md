# NORO Verify — demo assets catalog (real production data)

Generated 2026-09-27 from live GLEIF + SEC EDGAR via `runVerify`. No mocks.

| # | Company / query | Quality demonstrated | Notes |
|---|---|---|---|
| 1 | NVIDIA Corporation | Clean fully-verified profile | LEI `549300S4KLFTLO7GSQ80`, OFFICIAL_SOURCE, SEC ticker NVDA (SINGLE_SOURCE) |
| 2 | Apple Inc. | Strong multi-source provenance | GLEIF + SEC AAPL |
| 3 | Microsoft Corporation | Strong multi-source provenance | GLEIF + SEC MSFT |
| 4 | Amazon.com, Inc. | Clean verified + SEC | GLEIF + SEC AMZN |
| 5 | Meta Platforms, Inc. | Clean verified + SEC | GLEIF + SEC |
| 6 | Tesla, Inc. | Clean verified + SEC | GLEIF + SEC |
| 7 | HSBC Holdings plc | Cross-border (GB) + SEC | Jurisdiction GB, SEC HSBC |
| 8 | SAP SE | EU issuer + SEC | Jurisdiction DE/SE form, SEC SAP |
| 9 | Revolut Ltd | Non-US fintech identity | GLEIF profile |
| 10 | OpenAI OpCo, LLC | Useful identity check on newer entity | Live GLEIF match |
| 11 | JPMorgan Chase & Co. | Clean large-financial profile | GLEIF + SEC |
| 12 | Stripe, Inc. | Ambiguous-name → review candidates | Returns candidate list; NORO does not auto-pick |
| 13 | SoftBank Group | Ambiguous parent-group name | Multiple SoftBank Capital entities; pick-one UX |
| 14 | Siemens AG | Ambiguous corporate family | Pensionsfonds / Schweiz / Energy candidates |
| 15 | WeWork Companies LLC | Lapsed registration status | `registrationStatus=LAPSED`, entity still ACTIVE in GLEIF |
| 16 | Parent LEI fields (any clean profile) | Honest parent gap | `parentLei` / `ultimateParentLei` = REPORTED_NOT_PROVEN when GLEIF omits parent |
| 17 | SEC CIK/ticker fields | SEC EDGAR usefulness | Present when title similarity ≥70; else NOT_FOUND with note |
| 18 | Theranos / nonexistent | Not-found empty query | Legible 404 message, not a broken page |
| 19 | Upstream GLEIF 503 (fixture) | Graceful degradation | User-facing “temporarily unavailable” — unit proven |
| 20 | Cached NVIDIA repeat | Cache reuse | Cold ~743ms → cached ~0ms in-process |

Raw JSON: `reports/noro-data/verify-qa/samples.json`, `samples-extra.json`, `special-cases.json`.  
Example embedded on `/verify`: `src/lib/noro-data/verify/example-profile.json` (NVIDIA, live check).

Screenshot/clips for launch content: capture from `/verify` UI against these queries (see QA screenshots under `reports/noro-data/verify-qa/screenshots/` when recorded).
