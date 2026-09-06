# N0RO

From idea to product. We deliver.

## Sprint 1 — Customer Interview

Premium AI interview. Welcome → conversation → analysis.

## Sprint 2 — N0RO Brain

Chained agents produce a queryable Blueprint from the interview.

## Sprint 2.5 — Blueprint Studio

Interactive product workspace (not an AI report):

Overview · Business · Product · UX · Architecture · Database · API · Roadmap · Pricing

Cards, gauges, diagrams, Gantt, ER exports, approve/comment/history, lazy-loaded workspaces.

## Sprint 3 — Proposal Engine

Blueprint → fixed-price proposal → internal review → customer acceptance → deposit invoice (Stripe-ready).

### Key URLs

- App: [http://localhost:3000](http://localhost:3000)
- Internal review: [http://localhost:3000/internal/proposals](http://localhost:3000/internal/proposals)
- NORO Data (sandbox): [http://localhost:3000/data](http://localhost:3000/data)
- NORO Data console: `/data/console`
- NORO Data operator: `/internal/data`
- Customer proposal: `/p/[token]`
- PDF: `/p/[token]/pdf`

## Setup

Production persistence uses **Supabase Postgres** (Phase 01). Copy `.env.example` → `.env` and fill secrets from the Supabase dashboard.

```bash
npm install
# Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, and DATABASE_URL (Supabase Postgres URI)
npm run db:push
npm run dev
```

Required `.env` / Vercel env:

```
NEXT_PUBLIC_SUPABASE_URL=https://fxyyzhqnznxudpvqluev.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
# Vercel MUST use Transaction pooler :6543 (not db.*:5432)
DATABASE_URL=postgresql://postgres.fxyyzhqnznxudpvqluev:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1
DIRECT_URL=postgresql://postgres:[PASSWORD]@db.fxyyzhqnznxudpvqluev.supabase.co:5432/postgres
OPENAI_API_KEY=
PROPOSAL_CURRENCY=EUR
PROPOSAL_TAX_RATE=0.20
PROPOSAL_DEPOSIT_PERCENT=0.30
RESEND_API_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Copy pooler + direct URIs from **Supabase → Database → Connect**. Local SQLite (`file:./dev.db`) is not supported.

After setting `DATABASE_URL` (Transaction pooler `:6543`) on Vercel, tables are created automatically on deploy via `prisma db push`.

To bootstrap manually (Supabase SQL editor or local):

```bash
# local — use DIRECT_URL / direct :5432 when possible
npm run db:push
# or
npm run db:bootstrap
```

`prisma/supabase-bootstrap.sql` is the full Postgres DDL if you prefer pasting into the Supabase SQL editor.
