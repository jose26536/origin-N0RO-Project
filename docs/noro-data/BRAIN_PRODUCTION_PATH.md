# NORO Brain — Minimal Production Path

Recorded 2026-09-26 after PR #49 production deploy (Fly v37 / `1679ddc`).

## Current production-safe Brain surface

Full v4 Objective planner/executor (`/api/v1/brain/objectives`, MCP, tool DAG) is **not** on `main`.
It remains on stacked Loop E branches and must **not** be merged via PR #48.

### Live bounded workflow (PRODUCTION_PROVEN on n0ro.com)

`POST /api/v1/noro-data/ask`

- Auth: Bearer `noro_` key
- Behavior: store-first NL retrieve over owned graph / knowledge
- Cost: prepaid credits (TEST billing)
- Writes: no unrestricted autonomous graph mutation; Ask is retrieve + rank
- Provenance: returned in envelope
- Observability: honors `x-request-id` (proven on v37)

This is the **one bounded useful “Brain-like” production workflow** available without importing the stacked v4 runtime.

## What a full Brain PR must include (future, dedicated)

Cherry-pick / port from stacked tree **without** Smartlead/E2 probe baggage:

1. `src/lib/noro-data/v4/brain/*` (memory, methods, run/resume)
2. `src/app/api/v1/brain/objectives/**` routes
3. Flags default **OFF**: `NORO_AI_NATIVE_RUNTIME_ENABLED`, `NORO_BRAIN_HTTP_ENABLED`
4. Tenant strip + cross-tenant denial tests
5. Cost/approval gates; no paid acquisition without confirm
6. Durable store (Prisma sandbox or production-approved tables)

## Explicit non-goals of this path doc

- No Smartlead
- No prospect send
- No MCP enablement by default
- No live Stripe
- No paid Apollo/Coresignal from Brain tools by default

## Gate status

| Item | Status |
|---|---|
| Bounded Ask workflow | PRODUCTION_PROVEN |
| Full Objective Brain | OFF_PROD — needs dedicated PR |
| Operator input for full Brain | YES — approve dedicated Brain PR + flag enablement |
