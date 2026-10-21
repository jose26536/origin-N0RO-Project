# N0RO Marketplace — product flow (spec contract)

This document is the letter-perfect product contract for how a data owner enters N0RO Marketplace.
Implementation status is noted per step. Live Stripe purchase remains **disabled**.

## 1. How a data owner enters N0RO

1. **Owner creates account and uploads data**  
   CSV / JSON today (Excel → convert to CSV; API connection stubbed as “not enabled”).  
   Owner provides: dataset name, what it represents, origin, share/sell rights claim, licence.

2. **N0RO stores in private storage**  
   Original bytes under `$NORO_DATA_ROOT/marketplace/{accountId}/{datasetId}/`.  
   Assigns dataset ID, pipeline **version**, source/rights record, starts processing.

3. **AI Agents analyze and clean** (deterministic local agents; no paid cloud AI in this slice)  
   Duplicates, missing values, mixed formats, email/phone shape, inconsistencies, quality score.  
   Enrichment proposals only when seller rights allow.

4. **Quality report to owner**  
   Rows remaining, duplicates removed, enrichments added, sources, problems.  
   Owner **accepts** or **sends back to processing**.

5. **Dataset becomes a Marketplace product**  
   Owner sets price, licence, buyer permissions (CSV/JSON download and/or API), one-time vs subscription.  
   N0RO publishes only after **quality + rights** review are approved.

## 2. Six agents

| Agent | Role |
|---|---|
| 1 Data Inspector | Schema, columns, types, volume, missing, errors, sensitive flags |
| 2 Data Cleaner | Standardize names/addresses/dates/phones; dedupe with audit (no silent final delete) |
| 3 Entity Resolution | Merge same-company records; provenance of merges |
| 4 Enrichment & Verification | Allowed sources only; label found vs verified vs unconfirmed |
| 5 Quality & Rights Gate | Quality score + privacy/licence risks; **AI cannot alone decide legal sellability** |
| 6 Data Product Builder | Final schema, docs, field defs, quality report, API schema, CSV/JSON export package |

Original + processed version + modification log are retained. Wrong field changes can be reverted from the log or by owner reprocess (reload original).

## 3. Storage & selling via API

```
Data owners → Datasets + permissions + licences
       ↓
N0RO Data Engine → Clean · Match · Enrich · Score · Audit
       ↓
N0RO Data Warehouse → Private storage · Versions · Provenance
       ↓
Dataset sales (CSV/JSON)     N0RO Data API (search/filters/records)  [purchase gated]
       ↓
Business customers → API keys · Plans · Usage limits · Billing  [other NORO products; marketplace purchase disabled]
```

## 4. Revenue split (example, not final)

On a **$100** sale example: owner **$85** (85%) / N0RO **$15** (15%).  
Storage, AI, support, payment fees, refunds, enrichment may reduce N0RO margin.  
API subscriptions: pay sellers only when usage is attributable to their dataset id.

## 5. Growth loop

Owners bring datasets → agents standardize → approved products → buyers download/API → N0RO learns demand → owners refresh → new versions sold when licence allows.
