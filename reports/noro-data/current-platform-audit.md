# Stage 1 — Platform audit

**Auditor:** Platform Auditor (agent run)
**Date:** 2026-09-06
**Repo:** `ELkhomssi/noro` @ `main` then branch `cursor/noro-data-operating-loop-149a`
**Status:** Completed. Downstream reuse-vs-build calls are no longer `UNVERIFIED — pending repo access`.

## What this repo is

NORO App Factory: Next.js 16 App Router (`next@16.2.12`), React 19, Prisma 6 + Supabase Postgres, Tailwind 4, OpenAI, Resend. Sprints 1–31 live in-tree as compiler/factory packages under `src/lib/*`.

There was **no** NORO Data module, `DataProvider` interface, gateway, or data console before this cycle.

## Auth

| Item | Evidence | Reuse? |
|---|---|---|
| Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) | `src/lib/supabase/auth.ts`, `src/middleware.ts` | Yes for future customer identity. Sandbox console uses a dedicated cookie (`noro_data_sid`) so Data can be dogfooded without requiring a live Supabase session. |
| `getUser()` for authorization | Documented in `auth.ts` | Prefer this over client session if/when consoles leave sandbox. |

## Billing / Stripe

| Item | Evidence | Reuse? |
|---|---|---|
| Stripe SDK | **Not in `package.json`** | Cannot reuse a live billing system. App Factory is Stripe-*ready*, not Stripe-integrated. |
| Invoice model | `prisma/schema.prisma` `Invoice.readyForCheckout` | Deposit invoices for proposals, not metered API credits. |
| Proposal checkout copy | `CustomerProposalView.tsx`, `CommercialProposalPhase.tsx` | UI copy only. |

**Stage 8 implication:** standing up NORO Data billing is the **first** Stripe integration in this repo, not a second one. Prefer one Stripe account / one customer object spanning App Factory deposits and Data credit packs. Until keys exist, checkout stays disabled. Skill routing for a *new* usage-based billing integration is Stripe Metronome; V1 credit packs can use Checkout `mode: "payment"` as a thinner first step. See [console-and-commerce.md](./console-and-commerce.md).

## Persistence

| Item | Evidence |
|---|---|
| Postgres via Prisma | `prisma/schema.prisma`, `src/lib/db.ts` |
| Local SQLite | Explicitly disabled |
| Vercel | Transaction pooler `:6543` required |

NORO Data tables are added to the schema (`NoroDataAccount`, keys, ledger, usage, tickets, kill switch). **Runtime this cycle uses an in-memory store** so the sandbox runs without a `db push` and without writing secrets. Prisma models are the persistence contract for paid-beta.

## Hosting / secrets

- OpenAI and Resend keys in `.env.example`. No Stripe, no data-provider keys on `main`.
- Guardrail: generated apps never receive master upstream credentials. App Factory dogfood key is `NORO_DATA_APP_KEY` (scoped gateway token).

## Internal consoles already in tree

- `/internal/proposals` — proposal review
- No operator economics dashboard on `main` (exists on `cursor/unit-economics-infra-gate-cba6`, not merged)
- This cycle adds `/internal/data` (operator) and `/data/console` (customer), kept separate by design.

## Reuse-vs-build decisions (now FACT from repo)

| Need | Decision |
|---|---|
| HTTP API | Reuse Next.js App Router route handlers |
| Identity | Reuse Supabase later; sandbox cookie now |
| Billing | New Stripe integration when Stage 13 opens — cannot reuse a missing SDK |
| DB | Reuse Prisma/Supabase; memory store until `db push` |
| Design system | Reuse dark marketing tokens (`globals.css`, `font-display`) |
| DataProvider / gateway | **Build** — did not exist |
| HTML extract | **Build** small (no new HTML parser dependency) |
| FX rates | **Buy/reuse** Frankfurter + ECB public stats (no key) |
| IP geo | **Buy/reuse** IPinfo Lite (CC BY-SA) when a token is present |
| Web extract SaaS wrap | **Do not build** on Firecrawl/Jina — ToS block resale |

## Unchanged blockers (not Stage 1)

Portfolio Reviewer still must set margin floor, free-tier size, and the 10-customer window. Defaults live in `src/lib/noro-data/policy.ts` labeled PLACEHOLDER.
