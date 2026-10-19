# N0RO — First-Customer Sample Readiness

**Date:** 2026-10-19  
**Audience:** Internal + design-partner discussion (e.g. lead-gen agencies)  
**Data location:** Local scratch only — **not** production, **not** emailed automatically  

---

## 1. Niche chosen (data-driven, not assumed)

**Niche: New York City Active Home Improvement Contractors (DCWP-licensed)**

| Why this niche | Evidence |
|----------------|----------|
| Strongest **active + phone** licensed cohort in scratch | **13,385** Active HIC rows; **12,983** with `SOURCE_CONFIRMED` phone |
| Ordinary commercial operators (not charities) | City business license, trade category |
| Clear buyer persona for lead-gen agencies | Contractors / home services outreach |
| Licence allows commercial reuse under NYC Open Data ToU | `licenceId = us-nyc-open-data-tou` |
| Alternatives considered | CT emails (many registered-agent); UK Charity (wrong entity type); NY/FL SOS (no phones) |

Universe available for this niche (Active HIC with phone): **~12,983** organizations.

---

## 2. Sample file (local)

| Item | Value |
|------|-------|
| Path (git, phones redacted) | `reports/noro-company-data/fixtures/sample-nyc-hic-active-200.csv` |
| Path (local full phones) | `/tmp/noro-registry-data/sample-nyc-hic-active-200.FULL.csv` — **not committed**; share only after disclosure approval |
| Rows | **200** |
| Unique companies | 200 |
| Unique phones | 200 (full file); last-4 only in git |
| Missing address | 0 |
| Phone digit length | 10 for all 200 |
| Contact status | `SOURCE_CONFIRMED` only |
| Named people | **None** (organization phone only) |
| Snapshot / retrieval | 2026-10-19 |
| Source URL | https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh |

### Fields present

`id, jurisdiction, companyNumber, legalName, status, companyType, address_line1, city, postcode, sourceCode, licenceId, snapshotDate, source_label, sourceUrl, business_phone, contact_status`

### Missing / not claimed

- Email, website, owner name, employee count, revenue, mailbox verification, TCPA consent, “decision maker.”

### Quality rates (sample n=200)

| Metric | Rate |
|--------|------|
| Duplicate company numbers | 0% |
| Duplicate phones | 0% |
| Missing phone | 0% |
| Missing street address | 0% |
| Entity type | 100% Home Improvement Contractor |
| Status | 100% Active |

---

## 3. Sample API queries (local Company Data API shape)

Endpoints (from codebase):  
`GET /api/v1/company-data/companies?q=…` · `GET /api/v1/company-data/companies/[id]`

### Example search intent (SQL analogue run on scratch)

```sql
-- Active NYC HIC with phone matching "ROOF"
SELECT "companyNumber", "legalName", status, "companyType", phone
FROM ... WHERE sourceCode='us_nyc_lob' AND status ILIKE 'Active'
  AND "companyType"='Home Improvement Contractor' AND "legalName" ILIKE '%ROOF%'
LIMIT 5;
```

**Measured results (5 rows):**

| companyNumber | legalName | phone |
|---------------|-----------|-------|
| NYC-LOB-0673029-DCA | TRI-BORO INSULATING & ROOFING COMPANY, INCORPORATED | 7187929100 |
| NYC-LOB-0674099-DCA | FORT-CICA/ROOFING & GENERAL CONTRACTORS INC. | 7185859188 |
| NYC-LOB-0674344-DCA | M & F ROOFING, INC. | 7187431621 |
| NYC-LOB-0674782-DCA | PREMIER ROOFING CO., INC. | (718) 638-3711 |
| NYC-LOB-0690600-DCA | ROOSEVELT ROOFING & SHEET METAL WORKS INC. | 7184244707 |

Provenance on every row: NYC Open Data dataset `w7w3-xahh`, licence tag, snapshot date, `SOURCE_CONFIRMED` phone (not mailbox-verified).

---

## 4. What N0RO can reliably provide today vs cannot

| Can provide now (measured) | Cannot provide / must not claim |
|----------------------------|----------------------------------|
| NYC licensed trade lists with org phones | Verified-valid / TCPA-cleared mobiles |
| Large APPROVED SOS name+address corpora (NY, IA, PA, CO, CT, OR samples→growing) | Emails for NY/FL/IA/PA/OR/CO SOS |
| CT register emails (with agent-email caveat) | Named owners/officers as contacts |
| Provenance, licence class, snapshot date | FL as counsel-cleared commercial redistributable |
| Separate charity/EO layer if partner wants nonprofits | “National B2B email database” |
| Local API auth/quota patterns (unit-tested) | Production SLA / live coverage = scratch |

---

## 5. Suggested low-risk paid pilot (non-final pricing)

**Pilot name:** NYC Licensed Trades Phone Append (Home Improvement first)

| Element | Suggestion (discussion only — not final pricing) |
|---------|--------------------------------------------------|
| Deliverable | API or CSV refresh of Active HIC (+ optional 2–3 other NYC license categories) with org phone + address + provenance |
| Volume | Start with **~10–13k** Active HIC with phone; expand to other Active NYC categories (~35k+ phones across categories) |
| Cadence | Monthly re-pull from NYC Open Data |
| Success metric | Partner runs outreach; reports connect rate / list usability — **not** promised ROI |
| Commercial guardrails | Disclose SOURCE_CONFIRMED only; partner responsible for calling compliance; attribution/ToU of NYC Open Data |
| Upsell path | Add LA CC0 businesses (NAICS, no phone); CT emails; state SOS match-append later |
| Pricing posture | Use existing draft enterprise framing in `pricing-draft.ts` as **conversation starter only**; do not publish as committed rates |

---

## 6. Legal / licensing checks still outstanding

| Check | Status |
|-------|--------|
| NYC Open Data ToU vs resale of derived phone lists to agencies | **Needs counsel confirmation** before paid external distribution |
| Whether sample CSV may leave the company (NDA / partner agreement) | **Outstanding** — keep local until approved |
| CT email commercial use + registered-agent vs company contact | Confirm; document agent-email filter |
| FL Sunbiz commercial redistribution | REVIEW_REQUIRED — **exclude from pilot** |
| TCPA / PECR / UK GDPR for dialing/emailing | Partner responsibility; N0RO does not claim consent |
| No mailbox verification performed | Must stay disclosed |
| Chicago / SAM / paid SOS | Not in pilot |

**Do not** auto-email Lead Gen Jay or any prospect. Share only under human-approved NDA/pilot terms.

---

## 7. Honest one-liner for partners

> “We can deliver a provenance-backed list of **active NYC home-improvement licensees with organization phone numbers from official open data** — about **13k** today — plus a much larger company **identity/address** layer from approved state registers. We do **not** yet offer national verified emails or named decision-makers.”
