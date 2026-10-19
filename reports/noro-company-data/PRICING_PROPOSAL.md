# Draft pricing — Company Registry API (not live)

**Status:** Proposal only. Live Stripe checkout remains gated (`NORO_STRIPE_LIVE_CHECKOUT_ENABLED` off by default). No new live price IDs created.

## Measured cost basis

| Input | Value |
|---|---|
| Corpus | 8,127,107 US registry identity records |
| Contacts in corpus | 0 |
| Serving cost (local PG) | Low per request (indexed name / number lookup) |
| Existing API launch offer | $59/mo · 5,000 requests (live catalog; checkout still gated) |

Credits below are **recommendations** for a future dedicated Company Data product. Until approved, local API meters against the existing **API** launch entitlement.

## Proposed commercial tiers (display / conversation)

| Tier | Monthly | Included request credits* | Soft rate limit | Notes |
|---|---:|---:|---|---|
| Starter | **$250** | 25,000 | 60 req/min | Registry search + profile; provenance on every row |
| Growth | **$500** | 75,000 | 120 req/min | Higher volume; same field set |
| Scale | **$1,500** | 300,000 | 300 req/min | Not unlimited; fair-use anti-enumeration |
| Enterprise | **from $599** | Custom | Custom | Starting conversation price; tailored agreement → **contact@n0ro.com** |

\*One credit = one successful search page **or** one company profile GET. Empty/error responses may still debit after auth (same as other launch meters) — document in customer ToS when live.

## What is included (all tiers)

- Search by legal name / company number / jurisdiction / country (US in current corpus)
- Company profile: legal name, number, status, type, address, source URL, licence id, snapshot/updated timestamps
- Explicit verification posture: registry fields are **source-attributed**, not mailbox-verified
- API keys (issue / rotate / revoke) via existing N0RO console

## What is **not** included (do not promise)

- Email, phone, or named decision-maker coverage matching third-party contact providers
- Deliverability / SMTP verification
- Global (non-US) coverage until additional licensed datasets are loaded
- Unlimited export or full-database download
- Guaranteed savings vs current vendor spend

## Landing copy (approved themes)

**Headline:** How much are you currently spending on contact data?

**Support:** Compare your current contact-data spend with a company-data API built to help teams find and retrieve **company registry information** through one integration. Tell us whether your current spend is $250, $500, $1,500 per month, or more. Enterprise API access starts at $599/month, subject to coverage, usage limits, and a tailored agreement.

**Enterprise CTA:** contact@n0ro.com
