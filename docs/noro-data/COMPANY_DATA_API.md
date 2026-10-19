# Company Data API (public)

Base path: `/api/v1/company-data`  
Auth (search/get): `Authorization: Bearer noro_…`  
Catalog endpoints are public (no auth).

## Datasets

### `GET /api/v1/company-data/datasets`

List commercial niche products (coverage, source attribution, pricing, commercial gates). Does not return phone values.

### `GET /api/v1/company-data/datasets/{id}`

Fetch one dataset by id or slug (e.g. `nyc_active_home_improvement_contractor`).

### `POST /api/v1/company-data/datasets/{id}/purchase`

Purchase intent. Returns `403 purchase_disabled` until operator enables live checkout / live payments. No Stripe session is created while gated.

## Search

### `GET /api/v1/company-data/companies`

| Query | Notes |
|---|---|
| `q` | Legal-name contains (≥3 chars) |
| `companyNumber` | Exact match |
| `dataset` | Niche id/slug; applies product filters. Still requires `q`, `companyNumber`, or `id`. |
| `limit` / `offset` | 1–25 / 0–1000 |

Organization phones are **not** included in public responses. Paid phone delivery is enabled only after operator approval.

### `GET /api/v1/company-data/companies/{id}`

Fetch one company by id.

## Product: NYC Active Home Improvement Contractors

- Source: NYC DCWP Legally Operating Businesses (`w7w3-xahh`) via NYC Open Data
- Scope: Active · Home Improvement Contractor
- List price: **$299/month** (checkout disabled until approval)
- Source terms: NYC Local Law 11 / Open Data policy — public datasets without usage restrictions; attribution may be required when republishing
