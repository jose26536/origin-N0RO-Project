# Stage 8 — Console and commerce

Cycle: 2026-09-06. Gate: none — informs Stage 9. Consoles shipped in sandbox.

## Two consoles

### Customer Console — `/data/console`

- Email signup, no sales call
- API key issue / revoke, scoped (`*` or per-capability)
- Credit balance, usage history, cost-per-endpoint via credits
- Playground (in-browser call through the gateway)
- Docs + support on every session
- Near-ceiling banner (no dark patterns)
- Billing tab shows packs with **Checkout not live**

### Operator Console — `/internal/data`

- Never linked as a customer surface
- Kill switches (global + per capability)
- Portfolio metrics (signups, activation, free→paid, p50/p95, COGS)
- Stage 3 priority board
- Expansion flags
- Support reply (response time is a scored lever)

## Credit model

A **credit** is a dimensionless billable unit, not a vendor’s token.

| Endpoint | Credits | Why |
|---|---|---|
| fx.* | 1 | Cheap cached open data |
| geo.lookup | 1 | Lite lookup |
| web.metadata | 2 | Fetch + parse |
| web.extract | 5 | Fetch + extract |

Mapping to COGS is per-endpoint in the catalog (`internalCogsUsd`). Different endpoints can therefore share one balance without flattening upstream price differences.

Free grant: 500 credits (PLACEHOLDER). Cache hits are **0 credits** so customers are not punished for our TTL.

## Auth for the API

`Authorization: Bearer nd_sandbox_…` → hashed lookup → scope check → quota → kill switch → route.

App Factory and external callers use the same gateway. Master upstream credentials never leave the server.

## Billing integration point

Stage 1 audit: **there is no Stripe SDK in this repo**. Reuse means “one Stripe account when we add it,” not “call the existing Checkout.”

Recommended when Stage 13 opens (not implemented, no keys, no charges):

1. **V1 packs:** Stripe Checkout Session `mode: "payment"` for `CREDIT_PACKS`. Webhook credits the ledger. Restricted API key, never `sk_` in client. Do not pass `payment_method_types`. Tag `integration_identifier` on API 2026-03-25+.
2. **Scale:** Stripe Metronome for prepaid credits / UBB (Stripe skill default for new usage-based billing).
3. **Tax:** Stripe Tax only after an active registration. Enabling `automatic_tax` without a registration collects nothing and looks “on.”
4. **Customer Portal** for payment method updates.

Until then, the Billing tab is honest: packs are ASSUMPTION list prices, button disabled.

## Playground

Uses the caller’s own sandbox key so playground traffic is real usage (activation signal), not a hidden admin bypass.
