# Architecture & integration plan — Company Data API + Verify

## What already exists (reuse)

| Layer | Location | Reuse |
|---|---|---|
| Verify (GLEIF + SEC identity) | `src/lib/noro-data/verify/*`, `/api/v1/verify`, `/verify` | Keep as identity product; optional registry bridge |
| API keys (`noro_…`, SHA-256 hash, revoke) | `store.ts` / `persist.ts`, console `issue_key` / `revoke_key` | Bearer auth for Company Data API |
| Launch billing + quotas | `launch-offers.ts`, `launch-quota.ts`, Stripe gated by `NORO_STRIPE_LIVE_CHECKOUT_ENABLED` | Meter Company Data under existing **API** product (`api`) until dedicated Stripe prices are approved |
| Companies search (owned corpus / paid upstream) | `/api/v1/noro-data/companies/*` | **Do not** conflate with registry API; different legal posture (`internal-beta`, not freely redistributable upstream dumps) |

## Data plane

```
[Client] --Bearer noro_…--> [/api/v1/company-data/*]
                              |  auth: findKey + !revokedAt
                              |  entitlement: activeLaunchContract(account, "api") OR local-dev bypass flag OFF by default
                              |  quota: consumeLaunchQuota(..., "api")
                              v
                     [RegistryRepository]
                              |  NORO_REGISTRY_DATABASE_URL (loopback only)
                              v
                     PostgreSQL noro_registry_test
                     table NoroRegistryCompany
```

### Hosting constraint (blocker for production)

| Environment | Registry DB reachable? |
|---|---|
| This cloud agent VM | Yes — local `noro_registry_test` |
| Your Mac | Assumed yes locally — **not** visible to Vercel/Fly |
| Deployed N0RO backend | **No** — Mac Postgres is not a public service |

**Smallest safe production path (requires your approval, not done):**

1. Keep registry on a **private** Postgres (VPC / private network), separate from the primary Supabase app DB **or** as a read-only replica role.
2. Set `NORO_REGISTRY_DATABASE_URL` only in that private environment.
3. Do **not** bulk-upload the dump to a public host or commit it to Git.
4. Confirm redistribution rights per `licenceId` (`us-ny-open-ny`, `us-fl-sunbiz-informational`, `us-sec-edgar-public`) with counsel before commercial API exposure.

Until then, the API is **local-only** and returns `503 registry_unavailable` when the env URL is unset or non-loopback.

## Verify integration (kept separate)

| Concern | Status |
|---|---|
| Company identity matching | Verify: GLEIF/SEC; optional registry name/number candidates via bridge |
| Data enrichment | Registry fields only (legal name, number, address, status, provenance) |
| Email syntax / DNS / mailbox | **Not** part of Verify; Leads phase3 may have syntax; mailbox verification only with a real provider |
| Label “verified” | Never applied because an email exists in a DB — registry has **zero** emails |

Bridge module: `src/lib/noro-data/company-data/verify-bridge.ts`  
Returns `registryCandidates[]` with `fieldStatus: "SINGLE_SOURCE"` and source/licence metadata. Does not mutate Verify’s official GLEIF profile status.

## Safety controls (implemented locally)

- Loopback-only registry DSN
- Pagination: `limit` ≤ 25, `offset` ≤ 1000
- Search requires `q` (≥3 chars) and/or exact `companyNumber` / `id`
- No bulk export / dump endpoint
- Revoked keys rejected immediately (`findKey` already filters `revokedAt`)
- Usage recorded as `company-data.search` / `company-data.get` without logging secrets or full addresses in usage rows
- Responses never invent emails/phones; `contacts: []` with explicit note

## Non-goals (this PR)

- Deploy / production migration
- Live Stripe prices for $250/$500/$1500/$599 tiers
- Loading UK Companies House into this DB
- Expanding website-enrichment pilot or unfreezing cold email
- Copying the full dump off-VM
