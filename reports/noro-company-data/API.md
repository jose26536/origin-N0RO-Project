# Company Data API (local) — documentation

Base path: `/api/v1/company-data`  
Auth: `Authorization: Bearer noro_…` (existing N0RO Data API keys)  
Entitlement: active **API** launch contract (same product as `/data/api`)  
Registry: `NORO_REGISTRY_DATABASE_URL` (loopback only)

## Endpoints

### `GET /api/v1/company-data/companies`

Search registry companies.

| Query | Type | Notes |
|---|---|---|
| `q` | string | Legal-name prefix/contains (≥3 chars) via `nameNormalised` |
| `companyNumber` | string | Exact match |
| `jurisdiction` | string | e.g. `NY`, `FL`, `US` |
| `country` | string | Current corpus: `US` only |
| `sourceCode` | string | `us_ny` \| `us_fl` \| `us_sec` |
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
