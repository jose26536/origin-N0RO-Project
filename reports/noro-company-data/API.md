# Company Data API (local) — documentation

Base path: `/api/v1/company-data`  
Auth: `Authorization: Bearer noro_…` (existing N0RO Data API keys)  
Entitlement: active **API** launch contract (same product as `/data/api`)  
Registry: `NORO_REGISTRY_DATABASE_URL` (loopback only)

## Endpoints

### `GET /api/v1/company-data/datasets`

Public catalog of discoverable niche datasets (no auth). Returns coverage, source attribution, field availability, limitations, and commercial gates. Does **not** return phone values.

### `GET /api/v1/company-data/datasets/{id}`

Fetch one dataset by id or slug (e.g. `nyc_active_home_improvement_contractor` / `nyc-active-home-improvement-contractors`).

### `POST /api/v1/company-data/datasets/{id}/purchase`

Purchase intent for a niche dataset. Currently always `403 purchase_disabled` until redistribution rights are confirmed **and** live payments are explicitly approved. No Stripe session is created.

### `GET /api/v1/company-data/companies`

Search registry companies.

| Query | Type | Notes |
|---|---|---|
| `q` | string | Legal-name prefix/contains (≥3 chars) via `nameNormalised` |
| `companyNumber` | string | Exact match |
| `jurisdiction` | string | e.g. `NY`, `FL`, `US` |
| `country` | string | Current corpus: `US` only |
| `sourceCode` | string | e.g. `us_ny` \| `us_fl` \| `us_sec` \| `us_nyc_lob` |
| `dataset` | string | Niche id/slug; applies filters (NYC Active HIC → Active + Home Improvement Contractor + `us_nyc_lob`). Still requires `q` / `companyNumber` / `id` — full niche dump not allowed. Phone values withheld. |
| `status` | string | Optional exact status filter |
| `companyType` | string | Optional exact company-type filter |
| `limit` | int | 1–25 (default 10) |
| `offset` | int | 0–1000 (default 0) |

**Example**

```http
GET /api/v1/company-data/companies?q=wandering%20fox&limit=5
Authorization: Bearer noro_***
```

**Response (shape)**

```json
{
  "ok": true,
  "requestId": "req_…",
  "product": "company-data",
  "corpus": {
    "kind": "us_legal_entity_registry",
    "contactFields": false,
    "note": "This corpus has no email/phone/named-contact fields."
  },
  "pagination": { "limit": 5, "offset": 0, "returned": 1, "nextOffset": null },
  "results": [
    {
      "id": "…",
      "legalName": "WANDERING FOX INC",
      "jurisdiction": "FL",
      "companyNumber": "P19000004539",
      "country": "US",
      "status": "Active",
      "companyType": "DOMP",
      "registeredAddress": { "line1": "…", "postTown": "BELLAIR", "postcode": "33756" },
      "source": {
        "sourceCode": "us_fl",
        "sourceUrl": "…",
        "licenceId": "us-fl-sunbiz-informational",
        "snapshotDate": "2026-10-07",
        "updatedAt": "2026-10-18T…"
      },
      "fieldVerification": {
        "legalName": "SOURCE_ATTRIBUTED",
        "contacts": "NOT_PRESENT"
      },
      "contacts": []
    }
  ]
}
```

### `GET /api/v1/company-data/companies/{id}`

Fetch one company by registry `id`.

### Error codes

| HTTP | code | Meaning |
|---|---|---|
| 401 | `unauthorized` | Missing/invalid/revoked key |
| 402 | `trial_required` | No active API launch entitlement |
| 400 | `invalid_query` | Missing search criteria / bad pagination |
| 404 | `not_found` | Unknown id |
| 429 | `quota_exceeded` | API launch quota exhausted |
| 503 | `registry_unavailable` | DSN unset / non-loopback / DB error |

## Verify bridge

Optional helper used by Verify when the registry DSN is configured:

- Input: normalised company name and/or company number
- Output: up to 5 registry candidates with `SINGLE_SOURCE` attribution
- Does **not** mark emails verified (none exist)
