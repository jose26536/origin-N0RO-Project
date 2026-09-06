# Stage 6 — Unit economics (external self-serve)

Cycle: 2026-09-06. Every number is `FACT (cited)` or `ASSUMPTION`.

**Portfolio margin floor:** 60% gross at 1,000-customer scale — **PLACEHOLDER** (`PORTFOLIO_POLICY.marginFloorPctAt1000Customers`). Not a reviewer decision.

**Revenue model (ASSUMPTION):** prepaid credits. 1 credit list = $0.002. Packs $9 / $49 / $299 for 10k / 100k / 1M credits (`src/lib/noro-data/policy.ts`). Billing is **not live**; no Stripe charges this cycle.

**Free-tier COGS as CAC:** 500 credits (PLACEHOLDER) × mix below.

## COGS stack per successful uncached call

| Endpoint | Credits | List $ (ASSUMPTION) | Upstream COGS | NORO infra COGS (ASSUMPTION) | Gross margin if paid |
|---|---|---|---|---|---|
| fx.latest / fx.convert | 1 | 0.002 | $0 FACT (ECB/Frankfurter free, 2026-09-06) | 0.00001 | ~99.5% |
| geo.lookup | 1 | 0.002 | $0 FACT (IPinfo Lite free) | 0.00002 | ~99% |
| web.metadata | 2 | 0.004 | $0 (NORO fetch) | 0.0002 | ~95% |
| web.extract | 5 | 0.010 | $0 (NORO fetch) | 0.0004 | ~96% |

Stripe processing ~2.9% + $0.30 per *pack purchase*, not per call. At $9/pack that is ~6% FACT from Stripe published pricing *if* Checkout is used; **not incurred this cycle**.

## Free-tier CAC (ASSUMPTION)

Worst case: 500 credits all spent on extract = 100 extracts × $0.0004 = **$0.04 COGS / signup**.

Expected conversion until Stage 13 data: **5% ASSUMPTION**. Implied COGS-CAC = $0.80 per paying customer. Dominated by support time, not compute.

If conversion is 0% (possible — FX/geo have free substitutes), free-tier COGS is wasted but still < $1 / signup at this grant size.

## 4×4 grid — contribution $ / month (ASSUMPTION)

Assumptions: 50% of paid volume is FX/geo (1 credit), 50% is web.extract (5 credits); blended list $0.006/call; blended COGS $0.0002/call; customers each make N requests/month; ignore Stripe pack fees; ignore cache (cache improves margin).

| Customers \ req/mo | 100k | 1M | 10M | 100M |
|---|---|---|---|---|
| 10 | $5.8k | $58k | $580k | infra-bound — ASSUMPTION breaks |
| 100 | $58k | $580k | $5.8M | infra-bound |
| 1,000 | $580k | $5.8M | $58M | infra-bound |
| 10,000 | $5.8M | $58M | $580M | not modeled |

These cells are **illustrative ASSUMPTION arithmetic**, not a forecast. Demand at 10M req/customer is not evidenced. Treat only the **1,000 customers × 100k req** cell as the gate scenario: ~$580k contribution, gross margin ~97% blended — **clears the 60% placeholder floor**.

**Waiver:** none required for the FX/geo/web mix under these assumptions. Weather is excluded until Open-Meteo commercial COGS is a cited USD number.

## Risks that would miss the floor

- Web extract blocked/challenged pages drive retries (maintenance).
- If V1 were a Firecrawl reseller at Standard $99/100k credits (~$0.001/page FACT from https://www.firecrawl.dev/pricing 2026-09-06) sold at $0.01, margin still works — but that wrap is **NOT CLEARED**.
- FX-only customers may never convert (free Frankfurter). That is a Demand problem, not a margin problem.

## Stage 13 instrumentation (zero today)

signups, activated, hit-ceiling, converted, month-2 retained. Paying customers: **0/10**.
