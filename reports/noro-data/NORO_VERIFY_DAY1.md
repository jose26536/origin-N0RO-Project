# NORO Verify — Day 1 execution log

Date: 2026-09-26  
Branch: `cursor/noro-verify-launch-41bf` (from `cursor/noro-v4-stage-b1-identity-41bf`)

## Stripe status (confirmed, not assumed)

| Claim | Evidence |
|---|---|
| Mode | `STRIPE_SECRET_KEY` in this environment starts with `sk_test_` |
| Code gate | `src/lib/noro-data/billing.ts` → `stripeMode()`; `billingStatus().live` is always `false`; live keys return `live_key_refused` |
| Real live charge? | **NO.** `reports/noro-data/PRODUCTION-LAUNCH.md` records TEST PaymentIntent `pi_3UGH1x…` `livemode=false` amount `$9` |
| $39 Verify SKU | **Not in Stripe yet** — offer copy is live on `/verify`; checkout wiring deferred until operator authorizes a live-money action |

**STRIPE_STATUS = TEST_ONLY (audited + one historical TEST charge). No live charge has ever completed.**

## Landing + live demo

- Public page: `/verify`
- Public API: `GET|POST /api/v1/verify` (unauthenticated)
- Free tier: **3 checks ever**, signed HttpOnly cookie (`noro_verify_q`), paywall on 4th
- Engine: live GLEIF + optional SEC EDGAR name match (`src/lib/noro-data/verify/`)
- Per-field status: `OFFICIAL_SOURCE`, `SINGLE_SOURCE`, `REPORTED_NOT_PROVEN`, `AMBIGUOUS`, etc.

## Day-1 live proof run (10+ real companies)

Artifact: `/opt/cursor/artifacts/noro-verify-proofs/day1-verify-run.json`

| Query | Result |
|---|---|
| NVIDIA Corporation | PROFILE · LEI `549300S4KLFTLO7GSQ80` · SEC `NVDA` · parent `REPORTED_NOT_PROVEN` |
| Microsoft Corporation | PROFILE · LEI `INR2EJN1ERAN0W5ZP974` · SEC `MSFT` |
| Apple Inc. | PROFILE · LEI `HWUPKR0MPOU8FGXBT394` · SEC `AAPL` |
| Amazon.com, Inc. | PROFILE · LEI `ZXTILKJKG63JELOEG630` · SEC `AMZN` |
| Alphabet Inc. | PROFILE · LEI `5493006MHB84DD0ZWV18` · SEC `GOOGL` |
| Meta Platforms, Inc. | PROFILE · LEI `BQ4BKCS1HXDV9HN80Z93` · SEC `META` |
| Tesla, Inc. | PROFILE · LEI `54930043XZGB27CTOV49` · SEC `TSLA` |
| Stripe, Inc. | **AMBIGUOUS** (honest) — e.g. STRIPE GLOBAL HOLDINGS vs ACCENT STRIPE |
| OpenAI OpCo, LLC | PROFILE · LEI `984500C7AD3A48B9FP18` |
| Revolut Ltd | PROFILE · LEI `213800MQORWPL582SW82` |
| Sony Group Corporation | not_found on exact legalName filter (honest miss) |
| SoftBank Group Corp. | not_found on exact legalName filter (honest miss) |

Contradiction / uncertainty asset: Stripe ambiguous candidate list — product shows both instead of guessing.

## Blockers (STOP items for operator)

1. **Postal address** — still not supplied → blocks any real outbound send (§6).
2. **Live Stripe** — TEST only; first $100 path needs operator authorization for live mode + $39 price.
3. **Prospect list** — agent cannot invent personal relationships; operator must supply first 10 names/emails for Day 2 outreach.
4. **Send authorization** — even with address, no email leaves without explicit operator "send it".

## Deliberately not done (per plan)

- No real emails sent
- No live Stripe charge / product activation
- No Brain expansion, no scraping, no contact-database build
- No Week-4 public launch
