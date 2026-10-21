# Company Data API (public)

Base path: `/api/v1/company-data`  
Auth (search/get): `Authorization: Bearer noro_…`  
Catalog endpoints are public (no auth).

## Customer path (minimum)

1. Sign in via N0RO console / Google OAuth (`/auth/google` → product return).
2. Start an **API** launch trial (Stripe **test** mode until you authorize live checkout).
3. Issue an API key from the console (`/data/api` → `issueKey` scopes include `company-data` or `*`).
4. Call search:

```bash
curl -sS 'https://n0ro.fly.dev/api/v1/company-data/companies?q=microsoft&limit=5' \
  -H "Authorization: Bearer $NORO_API_KEY"
```

5. Each hit includes provenance: `source.licenceId`, `source.sourceUrl`, `source.snapshotDate`, `fieldVerification`.
6. Usage is recorded per key (`company-data.search` / `company-data.get`); launch quota applies.
7. **Payments:** dataset purchase stays `403 purchase_disabled` until redistribution rights + `COMPANY_DATA_PRICING_DRAFT.livePayments` + operator approval. Stripe live checkout requires `NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true` with live keys — leave off.

## Registry dependency

Search/get require `NORO_REGISTRY_DATABASE_URL` (Postgres). Default policy: **loopback only**. Private Fly hosts (`.internal` / `.flycast` / `fdaa:`) require explicit `NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1`.

Commercial responses default to cleared licences only:

- `us-ny-open-ny`
- `us-sec-edgar-public`

Florida (`us-fl-sunbiz-informational`) is **not** in the default allowlist. Override with `NORO_REGISTRY_PUBLIC_LICENCE_IDS`.

Until the secret is set in production, authenticated search returns `503 registry_unavailable`.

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

## Pricing (draft — not live checkout)

See `COMPANY_DATA_PRICING_DRAFT` in code: Starter $250 / Growth $500 / Scale $1500 / Enterprise from $599. Contractor Intelligence listing $299/mo — **purchase disabled**.

## Product: N0RO Contractor Intelligence

- **Brand:** N0RO Contractor Intelligence  
- **Description:** A curated directory of active home improvement contractors, with business identity, address, and available business phone data.  
- **List price:** $299/month (purchase disabled until source terms confirmed)  
- **Claims:** N0RO does **not** independently verify every record and does **not** own the underlying source data.  
- **Legal notice:** API/UI responses include a required attribution/disclaimer and snapshot date under `legal`.

## Verify enrichment

`POST /api/v1/verify` (session + trial) may attach `registryCandidates` from the same registry URL when configured — identity/provenance only, never mailbox verification.
