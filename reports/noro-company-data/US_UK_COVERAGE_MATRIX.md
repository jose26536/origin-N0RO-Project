# US + UK coverage matrix (measured vs planned)

**As of:** 2026-10-19  
**Rule:** A jurisdiction is **imported** only when rows exist in local `noro_registry_test` with that `sourceCode`. Discovery ≠ coverage.

Licence classes: `APPROVED` · `REVIEW_REQUIRED` · `REJECTED` · `PAID_ONLY` · `UNKNOWN`

## Summary

| Region | Jurisdictions | Free APPROVED bulk available | Imported in local DB | Gap |
|---|---:|---:|---:|---|
| US states + DC | 51 | ~8–10 with clear open-data bulk | **4** (NY, FL*, SEC federal, CO) + CT sample | Most SOS are PAID_ONLY or search-only |
| UK | 1 (Companies House covers EW/SC/NI) | Yes (Free Company Data Product) | **25,000** sample (part1) | Full ~5M+ live companies not yet loaded |
| Federal LEI | GLEIF | Yes (CC0) | 0 | Planned |

\*FL licence remains `REVIEW_REQUIRED` (“informational”) — already in corpus; do not expand commercial claims until counsel OK.

## Imported locally (measured)

| Jurisdiction | sourceCode | Rows | Licence | Last import | Fields present | Contacts |
|---|---|---:|---|---|---|---|
| NY | `us_ny` | 4,300,379 | APPROVED (OPEN-NY) | prior (2026-10-17) | name, number, status, address | 0 |
| FL | `us_fl` | 3,818,699 | REVIEW_REQUIRED | prior (2026-10-17) | name, number, status, address, type | 0 |
| US (SEC) | `us_sec` | 8,029 | APPROVED | prior | name, CIK/ticker | 0 |
| CO | `us_co` | **5,000** | APPROVED (Public Domain) | 2026-10-19 sample | name, number, status, type, address | 0 |
| CT | `us_ct` | **2,000** | APPROVED (Public Domain) | 2026-10-19 sample | name, number, status, address | 0 in sample |
| GB (CH) | `uk_ch` | **25,000** | APPROVED (public register; not OGL) | 2026-10-19 sample | name, number, status, type, address, SIC in facts | 0 |

## US states + DC

| Code | Source discovered | Bulk free? | Approx records | Fields | Licence | Import status | Notes |
|---|---|---|---|---|---|---|---|
| AL | SOS search | No | unknown | — | REJECTED / PAID | not imported | No free full dump found |
| AK | Corporations CSV | Limited | unknown | name/num/addr/officers | REVIEW_REQUIRED | not imported | Needs ToU review |
| AZ | SOS extract | Paid $1,000 | unknown | — | PAID_ONLY | not imported | Needs approval to buy |
| AR | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| CA | Master Unload | Paid ~$100 | large | entity core | PAID_ONLY | not imported | Cheapest strategic paid option |
| CO | data.colorado.gov `4ykn-tg5h` | Yes | ~3.1M | name/num/status/addr/agent | APPROVED | **sample 5k** | Full load next |
| CT | data.ct.gov `n7gp-d28j` | Yes | ~1.3M | name/num/status/addr (+ email on some) | APPROVED | **sample** | Contact emails → separate table only |
| DE | SOS | No free bulk | unknown | — | REJECTED | not imported | Major incorporation state gap |
| DC | opendata.dc.gov | Yes | ~0.5M | name/num/status/addr/email | APPROVED | adapter ready | Sample pending stable endpoint |
| FL | Sunbiz cordata | Free download | ~3.8M active | name/num/status/addr | REVIEW_REQUIRED | **imported** | Informational ToU |
| GA | SOS FTP | Paid | unknown | — | PAID_ONLY | not imported | |
| HI | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| ID | SOS | Unknown/paid | unknown | — | UNKNOWN | not imported | |
| IL | Transparency ZIPs | Free files | unknown | name/num/addr | REVIEW_REQUIRED | not imported | Scrape of search UI banned |
| IN | SOS bulk | Paid $8k+ | unknown | — | PAID_ONLY | not imported | |
| IA | data.iowa.gov #554 | Yes | unknown | name/num/addr | APPROVED (CC BY) | not imported | Next free load |
| KS | SOS | Unknown | unknown | — | UNKNOWN | not imported | |
| KY | Bulk Data Service | Paid $2k/mo | large | — | PAID_ONLY | not imported | |
| LA | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| ME | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| MD | SOS | No free bulk | unknown | — | REJECTED | not imported | |
| MA | SOS | Paid $4.8k/yr | large | — | PAID_ONLY | not imported | |
| MI | SOS | No free bulk | unknown | — | REJECTED | not imported | |
| MN | MBLS bulk | Paid $710 + licence | large | — | PAID_ONLY | not imported | Resale restricted |
| MS | SOS | Unknown | unknown | — | UNKNOWN | not imported | |
| MO | SOS | No free bulk | unknown | — | REJECTED | not imported | |
| MT | SOS | Unknown | unknown | — | UNKNOWN | not imported | |
| NE | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| NV | SOS | Paid ~$125 | unknown | — | PAID_ONLY | not imported | Cheap paid option |
| NH | SOS | No free bulk | unknown | — | REJECTED | not imported | |
| NJ | SOS | Quote ≥500 | unknown | — | PAID_ONLY | not imported | |
| NM | SOS | Unknown | unknown | — | UNKNOWN | not imported | |
| NY | Open NY `n9v6-gdp6` | Yes | 4.30M | name/num/addr/status | APPROVED | **imported** | Active only |
| NC | SOS subscription | Paid | unknown | — | PAID_ONLY | not imported | |
| ND | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| OH | Monthly filing reports | Increments only | increments | partial | REVIEW_REQUIRED | not imported | Not full register |
| OK | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| OR | data.oregon.gov `tckn-sxa6` | Yes | ~0.57M entities | name/num/addr | APPROVED | adapter ready | Dedup by registry_number |
| PA | data.pa.gov `xvd7-5r2c` | Yes | ~2.38M entities | name/num/addr | APPROVED | adapter ready | Dedup by filing_number |
| RI | SOS | No free bulk | unknown | — | REJECTED | not imported | |
| SC | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| SD | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| TN | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| TX | SOS Master | Paid $1.3k+ | large | — | PAID_ONLY | not imported | CPA franchise list ≠ SOS |
| UT | SOS | Paid | unknown | — | PAID_ONLY | not imported | |
| VT | Bulk (account) | Free w/ account | unknown | — | REVIEW_REQUIRED | not imported | |
| VA | SCC open CSVs | Files (stale) | unknown | name/num/addr | REVIEW_REQUIRED | not imported | Corp file last noted 2024-11 |
| WA | Extract retired | No | — | — | REJECTED | not imported | Retired Aug 2024 |
| WV | SOS | Paid $12k | unknown | — | PAID_ONLY | not imported | |
| WI | SOS | Paid ~$40 | unknown | — | PAID_ONLY | not imported | Cheapest paid option |
| WY | SOS | No free bulk | unknown | — | REJECTED | not imported | |

## UK

| Nation | Covered by CH Free Product? | Import status | Contacts |
|---|---|---|---|
| England | Yes | sample 25k (GB) | None in Free Product |
| Wales | Yes | same | None |
| Scotland | Yes | same | None |
| Northern Ireland | Yes | same | None |

## Federal / national

| Source | Licence | Import status |
|---|---|---|
| SEC company_tickers | APPROVED | imported 8,029 |
| SEC submissions.zip | APPROVED | not imported |
| GLEIF Golden Copy | APPROVED (CC0) | not imported |
| SAM.gov Entity | REVIEW_REQUIRED | not imported — redistribution caveats |
| Census CBP | APPROVED stats | N/A — not a company register |

## Next free loads (priority)

1. Finish UK Free Product parts 1–7 (after storage approval)
2. Full CO, CT, PA, OR, DC, IA
3. GLEIF Golden Copy
4. Counsel review for FL commercial API exposure
5. Optional cheapest paid: WI ($40), CA ($100), NV ($125) — **needs explicit approval**
