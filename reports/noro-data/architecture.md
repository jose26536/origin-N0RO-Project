# Stage 7 — Architecture

Cycle: 2026-09-06.

## Standing shape

```
Customer Console (external)          App Factory (internal caller)
   keys · credits · playground · docs · support
                    │
                    ▼
           NORO Data SDK   noro.data.<category>.<action>(...)
                    │
                    ▼
           NORO Data Gateway  auth · per-key quota · spend · kill switch
                    │
                    ▼
           Provider Router    DataProvider: supports / estimateCost / fetch /
                              normalize / health / usage
                              primary → fallback → circuit breaker → retry
                              → dedup → cache → cost-aware routing
                    │
                    ▼
           Normalization (stable schema) → Cache → Enrichment (inferred tagged)
                    │
                    ▼
           Structured response (fieldProvenance: raw | inferred)
                    │
                    ▼
           Internal Operator Console (never public)
             provider health · routing · cost · portfolio · kill switch
```

## Contract

- `DataProvider` lives in `src/lib/noro-data/types.ts`. Adding a provider behind an existing endpoint is always safe.
- Changing a response shape is a breaking change and a platform-evolution backlog item. None this cycle.
- Failure mode: `fabricated: false` on every error. Tests cover both-providers-down.
- SSRF guard on customer-directed fetch (`src/lib/noro-data/ssrf.ts`).
- Secrets: hashed API keys (sha256). Upstream tokens only in env, never in responses.

## Fit against existing NORO

| Existing | Change |
|---|---|
| Next.js App Router | New routes under `/data`, `/internal/data`, `/api/v1/noro-data/*` |
| Prisma/Supabase | New models; runtime still memory-backed |
| Supabase Auth | Not required for sandbox |
| Stripe | Not present — no billing code path charges a card |
| Public App Factory compiler | No breaking change. Dogfood client: `src/lib/noro-data/app-factory.ts` |

## Platform-evolution backlog (not this cycle)

1. Persist store to Prisma when `db push` is approved for production.
2. Swap sandbox cookie for Supabase Auth.
3. Metronome or Checkout for credit packs.
4. Weather provider behind Open-Meteo commercial or self-host.
5. Response schema versioning header.
