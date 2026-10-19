# Test results — Company Data API (local)

**Date:** 2026-10-19

## Unit tests

Command:

```bash
NORO_DATA_STORE=memory node --import tsx --test src/lib/noro-data/company-data/company-data.test.ts
```

Result: **9/9 passed** (auth/revoke, provenance, pagination validation, quota, verify bridge, pricing draft, loopback URL gate).

## Verify regression

Command:

```bash
NORO_DATA_STORE=memory node --import tsx --test src/lib/noro-data/verify/*.test.ts
```

Result: **11/11 passed**.

## Live local registry smoke

Command (DSN via env only; redacted in output):

```bash
NORO_REGISTRY_DATABASE_URL=postgresql://***@127.0.0.1:5432/noro_registry_test \
  node --import tsx scripts/company-data-registry-smoke.mjs
```

Result: **ok** — `WANDERING FOX INC` returned; `contactsEmpty: true`; `fieldVerification.contacts: NOT_PRESENT`; licence `us-fl-sunbiz-informational`.

## Not run / not claimed

- Full `npm test` suite (large; unrelated failures may exist historically)
- Live Stripe checkout (gated off)
- Production deploy
- Mac host PostgreSQL (not reachable from this environment)
