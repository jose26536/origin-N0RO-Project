# NYC Active HIC — Buyer-Facing Spec & Pilot Recommendation

**Audience:** Design partners / lead-gen operators evaluating a narrow paid pilot  
**Data:** Local scratch only until legal + disclosure approval  
**Not claimed:** Verified emails, deliverability, TCPA consent, nationwide contractor coverage  

---

## 1. Product one-liner

> Provenance-backed **Active NYC Home Improvement Contractor** records with **organization phone numbers as published on NYC Open Data**, refreshed from the official DCWP dataset — not a verified calling list and not a national contractor database.

---

## 2. Data specification (buyer-facing)

### Included fields

| Field | Description | Confidence |
|-------|-------------|------------|
| `companyNumber` | Prefixed NYC license id (`NYC-LOB-…-DCA`) | Source |
| `legalName` | Business name on license | Source |
| `status` | License status (`Active` for pilot set) | Source |
| `companyType` | `Home Improvement Contractor` | Source |
| `address` | Street, city, postcode, borough when present | Source |
| `business_phone` | `contact_phone` from open dataset | **SOURCE_CONFIRMED** only |
| `provenance` | source URL, snapshot date, publisher, licence tag | Source |

### Explicitly excluded / unavailable

| Field | Status |
|-------|--------|
| Email | **Not in source** |
| Website | **Not in source** |
| Owner / named contact | **Not provided** |
| Independent phone verification | **Not performed** |
| Consent / DNC / TCPA flags | **Not provided** — buyer responsibility |
| Revenue, employees, job history | **Not provided** |

### Coverage statement

| Scope | Measured (scratch, 2026-10-19) |
|-------|--------------------------------|
| Active HIC licenses | 13,385 |
| With SOURCE_CONFIRMED phone | 12,983 |
| Unique phone values | 12,845 |
| Geography | NYC licensees (addresses may include Outside NYC) |
| Not covered | Unlicensed operators; expired licenses; other trades unless separately scoped |

### Sample API response (redacted)

See `fixtures/sample-nyc-hic-api-response.json`. Illustrative shape:

```json
{
  "ok": true,
  "niche": "nyc_active_home_improvement_contractor",
  "disclaimer": "SOURCE_CONFIRMED phones only; not independently verified; not TCPA consent.",
  "results": [
    {
      "companyNumber": "NYC-LOB-……-DCA",
      "legalName": "EXAMPLE CONTRACTOR INC.",
      "status": "Active",
      "companyType": "Home Improvement Contractor",
      "address": { "line1": "…", "city": "…", "postcode": "…", "borough": "…" },
      "contacts": [
        {
          "type": "business_phone",
          "value": "***-***-1234",
          "status": "SOURCE_CONFIRMED",
          "independentlyVerified": false
        }
      ],
      "provenance": {
        "sourceUrl": "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
        "snapshotDate": "2026-10-19",
        "publisher": "NYC DCWP"
      }
    }
  ]
}
```

### Evaluation sample

| File | Contents |
|------|----------|
| `fixtures/sample-nyc-hic-eval-100.csv` | 100 records, phones redacted, borough-stratified |
| Local full phones | `/tmp/noro-registry-data/pilot-nyc-hic/eval-100.FULL.csv` — share only after approval |

---

## 3. What differentiates this from “just download the free CSV”

| Free public list alone | N0RO pilot packaging |
|------------------------|----------------------|
| Raw multi-category LOB dump (~72k+ rows, many statuses/types) | **Filtered Active HIC** subset with measured counts |
| No stable product schema / IDs | Stable `companyNumber`, JSON address, contact table semantics |
| No verification-status vocabulary | Explicit **SOURCE_CONFIRMED** vs verified=false |
| Manual re-download / DIY dedupe | Repeatable ingest, snapshot date, provenance fields |
| No API contract | Sample API shape + auth/quota patterns in product code |
| Buyer must interpret licence risk alone | **Legal questions flagged**; pilot gated on counsel |

Differentiation is **packaging, filtering, provenance, and operational refresh** — not exclusive ownership of the underlying public fields.

---

## 4. Pilot recommendation

**Recommendation: proceed with a small paid pilot only after L1–L4 legal review (see quality report).**  
Data quality for the narrow niche is **sufficient to evaluate** (≈12.8k Active HIC with 10-digit source phones; 0% missing address; live SODA count matches). Source **resale clearance is not established** from dataset metadata alone.

### If counsel clears redistribution

| Element | Proposal (discussion only — not final pricing) |
|---------|-----------------------------------------------|
| Deliverable | Monthly refresh of Active HIC with org phone + address + provenance (API and/or CSV) |
| Volume | Up to **~12,800–13,000** usable records (Tier C/D) |
| Optional add-on | 1–2 adjacent Active NYC categories (e.g. Electronics Store) — separately measured |
| Buyer receives | Filtered, documented, refreshable feed with status vocabulary |
| Remains unverified | Phone liveness, ownership of handset, consent, email/web, named decision-maker |
| Buyer obligations | Calling/SMS compliance, suppression lists, use within agreed ToU |
| Pricing | Conversation only; use internal draft framing — **not published as committed rates** |

### If counsel does **not** clear resale

Offer only: (a) internal enrichment for N0RO products that do not redistribute phones, or (b) “match/append against buyer’s own list” under a different legal theory after review — **do not sell the raw phone list**.

---

## 5. How many records are genuinely usable?

| Answer | Number |
|--------|-------:|
| Active HIC with address | 13,385 |
| Usable for org-phone pilot (Active + phone) | **12,983** |
| Preferable dialable shape (10-digit) | **12,966** |
| Unique phone destinations | **12,845** |

Emails/websites usable in this niche: **0**.

---

## 6. Three biggest blockers to the first paying customer

1. **Legal clearance for commercial redistribution of NYC `contact_phone`** (dataset has null machine-readable license; public ≠ cleared for resale).  
2. **No independent verification / consent layer** — sophisticated buyers will ask; we must not overclaim.  
3. **Narrow geography + no email** — strong for a NYC trades pilot, weak as a “national leads” story; needs honest positioning.

---

## 7. Practical validation plan (no paid tools, no automated outreach)

| Step | Method | Pass criteria |
|------|--------|---------------|
| 1. Recount vs live SODA | `$select=count(*)` Active HIC (+ phone not null) | Within ~1% of scratch |
| 2. Spot-check 20 licenses | Manual open of NYC Open Data row or DCWP license lookup | Name/status/phone match source |
| 3. Phone shape audit | Digit-length + shared-phone SQL (already run) | Document 10-digit rate & shared phones |
| 4. Partner silent test | Partner dials **their own** small holdout (≤50) under **their** compliance | Qualitative connect/voicemail/wrong-number notes — N0RO does not auto-dial |
| 5. Refresh dry-run | Re-pull weekly SODA page; diff Active HIC count | Pipeline still matches portal |
| 6. Legal memo | Counsel answers L1–L4 before invoice | Written go/no-go on redistribution |

---

## 8. Commit / disclosure rules

- Git contains **redacted** phones only.  
- Full evaluation CSV stays under `/tmp/noro-registry-data/pilot-nyc-hic/`.  
- Do not email prospects or attach full phones to the PR.  
- Do not deploy to production as part of this pilot pack.
