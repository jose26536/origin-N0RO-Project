# NORO Verify — PUBLIC LAUNCH

**Status:** LIVE product path shipping to production  
**URL:** https://n0ro.com/verify  
**Price:** Free · 3 company checks · no card · **$39/mo · 50 checks**  
**Sources used today:** GLEIF + SEC EDGAR (evidence per field)  
**Stripe live checkout:** gated (`NORO_STRIPE_LIVE_CHECKOUT_ENABLED` off) — free traction is not blocked.

## What it is (one sentence)

Give NORO a company name; get a verified legal-identity profile with source + retrieval date on every field — not a scrape, not a guess.

## Proof examples (real, not mocked)

Try these on https://n0ro.com/verify :

| Example | What you should see |
|---|---|
| `NVIDIA Corporation` | Clean OFFICIAL_SOURCE + SEC ticker |
| `Apple Inc.` | Clean multi-source |
| `Stripe, Inc.` | Ambiguous candidates — pick one |
| `WeWork Companies LLC` | Registration **LAPSED** |
| `zzzznotacompany999` | Honest not-found |

More: `reports/noro-data/verify-qa/DEMO_ASSETS.md`

## Launch post (copy-paste ready)

### Short (X / LinkedIn / Indie Hackers / HN Show)

NORO Verify is live: https://n0ro.com/verify

Type a company name. Get legal identity with evidence — GLEIF + SEC EDGAR — confidence and source date on every field.

Free: 3 checks, no card.  
Paid: $39/mo for 50 checks.

No scrape. No invented parents. Ambiguous names ask you to pick.

If you diligence companies, research accounts, or check counterparties by hand — try it and tell me what broke.

### Longer (Product Hunt / blog / email newsletter — when authorized)

NORO Verify ships today.

Most “company data” products either dump a scrape or hide uncertainty. Verify does the opposite: every field carries a status (OFFICIAL_SOURCE, SINGLE_SOURCE, NOT_FOUND, REPORTED_NOT_PROVEN, AMBIGUOUS) plus the registry it came from and when it was checked.

Free tier is three lifetime checks with no signup wall for the first result. Paid is $39/month for 50 checks. Live card charges stay gated until we flip the operator flag — free users are welcome now.

Start here: https://n0ro.com/verify

## Channels (lawful, no bulk spam)

1. Public post on X / LinkedIn from operator account (operator posts)
2. Relevant public communities that allow product shares (Indie Hackers, HN Show HN) — operator posts
3. Direct outreach via published contact forms only — messages prepared, **not sent** until postal/DKIM/send auth for email; contact forms can be used when operator authorizes per batch
4. Homepage nav → Verify

## Do not

- Fake users, testimonials, or metrics
- Bulk-spam
- Enable live Stripe checkout without operator flag
- Send email without postal + DKIM + explicit auth
