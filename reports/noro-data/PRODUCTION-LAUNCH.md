# NORO Data production launch evidence

Recorded 2026-09-16 against Fly app `n0ro` image `deployment-01M2MZ8D5DX25Q9GHJV1H25B61`.

This is a store-first Data API, not a proxy aggregator. Social platforms are not acquired.

## Production HTTPS evidence

| Probe | Result |
| --- | --- |
| Customer A `fx.latest` EUR | 200 real ECB table, `origin=STORE_HIT` (fresh stored rates after prior acquire) |
| Customer B same EUR | 200 `STORE_HIT`, credits 499 — no second Frankfurter call |
| `fx.convert` 10 EUR→USD | 200 `DERIVED` converted `11.539` |
| `content.search` sources=web,reddit,youtube | 200 `SEARCH`; reddit+youtube in `unavailable` |
| Invalid key | 401 `unauthorized` |
| Rotate | old secret 401; new secret 200 `STORE_HIT` |
| 20 concurrent B | all `STORE_HIT` |
| `web.metadata` example.com A1 | 200 `REFRESH` title Example Domain |
| A2 same URL | `STORE_HIT` |
| Customer B same URL | `STORE_HIT` (300s NORO-owned TTL cache, not a resale corpus) |
| Operator API | 403 `DENIED` |
| `/internal/data` | DENIED |
| Stripe Checkout Session | `cs_test_…` created; unpaid confirm `not_paid` |
| Stripe TEST PaymentIntent | `pi_3UGH1xRqPdHqbYeA1pkyfNX6` `succeeded` `livemode=false` amount 900 |
| Confirm grant | `VERIFIED_EXTERNAL_PAYMENT` +10000 credits; 500→10500; `paidCentsLifetime=900` |
| Duplicate confirm | `duplicate=true`, credits stay 10500 |
| FX after top-up | `STORE_HIT` credits 10499 |

Tests: 228/228. Typecheck pass. Lint pass on NORO Data paths. Production image built and deployed.

## Verdict

`LAUNCH_CANDIDATE` — not `PRODUCTION_LAUNCH_PROVEN`.

Still blocked for a full customer-money launch: email-only identity, Stripe Dashboard webhook delivery not observed (confirm path proven instead), `NORO_INTERNAL_OPERATOR_KEY` unset, `IPINFO_LITE_TOKEN` unset, social sources `LEGAL_TERMS_UNVERIFIED`, catalog state still `internal-beta`, credit pack prices remain ASSUMPTION, production 500-credit drain not executed (402 covered in tests).
