# Company Data API (public)

Base path: `/api/v1/company-data`  
Auth (search/get): `Authorization: Bearer noro_…`  
Catalog endpoints are public (no auth).

## Datasets

### `GET /api/v1/company-data/datasets`

List commercial products (brand, coverage, pricing, commercial gates, legal notice). Does not return phone values. Does not expose internal acquisition tooling.

### `GET /api/v1/company-data/datasets/{id}`

Fetch one product by id or slug (e.g. `noro_contractor_intelligence` / `noro-contractor-intelligence`).

### `POST /api/v1/company-data/datasets/{id}/purchase`

Purchase intent. Returns `403 purchase_disabled` until source terms / redistribution requirements are confirmed **and** operator enables live checkout. No Stripe session is created while gated.

## Search

### `GET /api/v1/company-data/companies`

| Query | Notes |
|---|---|
| `q` | Legal-name contains (≥3 chars) |
| `companyNumber` | Exact match |
| `dataset` | Product id/slug; applies product filters. Still requires `q`, `companyNumber`, or `id`. |
| `limit` / `offset` | 1–25 / 0–1000 |

Business phones are **not** included in public responses. Paid phone delivery is enabled only after operator approval.

### `GET /api/v1/company-data/companies/{id}`

Fetch one company by id.

## Product: N0RO Contractor Intelligence

- **Brand:** N0RO Contractor Intelligence  
- **Description:** A curated directory of active home improvement contractors, with business identity, address, and available business phone data.  
- **List price:** $299/month (purchase disabled until source terms confirmed)  
- **Claims:** N0RO does **not** independently verify every record and does **not** own the underlying source data.  
- **Legal notice:** API/UI responses include a required attribution/disclaimer and snapshot date under `legal`.
