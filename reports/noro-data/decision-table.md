# Stage 17 — Master decision table

Cycle: **2026-09-06** (first row). Diff vs prior: n/a.

Paying-customer cells use **n/10**. Costs tagged FACT/ASSUMPTION.

| Layer | Status | Evidence | Cost (FACT/ASSUMPTION) | Time-to-Revenue | Paying Customers | Risk | Next Action | Cycle |
|---|---|---|---|---|---|---|---|---|
| Market | researching | WTP exists for extract/search/FX/geo (cited Stage 2) | — | — | — | Free substitutes for FX/geo | Keep hunting WTP, not signups | 2026-09-06 |
| Social Data | deferred | Platform ToS; pattern-only WTP | — | — | 0/10 | Redistribution 10/10 | Do not build | 2026-09-06 |
| Web Data | internal-beta | NORO-owned fetch; Firecrawl wrap NOT CLEARED | ASSUMPTION $0.0004/extract | ~2 weeks after PO sign-off | 0/10 | Target-site ToS; bot walls | Dogfood extract; no paid ads | 2026-09-06 |
| Search | deferred | Brave ToS forbid resale of results | — | — | 0/10 | Legal | Stay deferred | 2026-09-06 |
| Trends | researching | No cleared source this cycle | — | — | 0/10 | — | No V1 | 2026-09-06 |
| Intent | researching | No cleared source this cycle | — | — | 0/10 | — | No V1 | 2026-09-06 |
| Provider Layer | building | DataProvider + router + circuit + cache in `src/lib/noro-data` | reuse Next.js | — | — | Memory store not durable | Prisma persist when db push approved | 2026-09-06 |
| Console & Commerce | internal-beta | `/data/console` + `/internal/data` | reuse UI tokens | — | — | Cookie auth is sandbox-grade | Stripe only at Stage 13 | 2026-09-06 |
| Developer Acquisition | researching | Docs live; no community posts | ~0 | — | — | Posting too early | Publish problem-first guides after PO sign-off | 2026-09-06 |
| Billing | researching | No Stripe SDK in repo (Stage 1 FACT) | $0 this cycle | — | — | Standing up Stripe is new | Checkout packs when paid beta opens; Metronome at scale | 2026-09-06 |
| App Factory (internal customer) | researching | SDK stub `app-factory.ts`; not wired through compiler | — | — | — | Dogfood gate not run | Call fx.latest from a generated-app path in a later cycle | 2026-09-06 |
| External API (customer-facing) | internal-beta | Gateway `/api/v1/noro-data/*` | ASSUMPTION list $0.002/credit | 1–2 weeks | **0/10** | Legal conditions on extract/geo | Iterate spec/distribution before deprecate | 2026-09-06 |
| Economics | researching | 1k×100k cell clears 60% placeholder floor | ASSUMPTION | — | — | Floor is placeholder | Portfolio Reviewer must set real floor | 2026-09-06 |

**Deprecate gate:** any future `deprecated` state needs customer notice, Stage 5 retention, SDK warnings. No silent removal.
