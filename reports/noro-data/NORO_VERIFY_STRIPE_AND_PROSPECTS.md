# NORO Verify — Stripe live-ready + prospect research report

Date: 2026-09-27  
Branch: `cursor/noro-verify-launch-41bf`  
Policy: `FIRST_REAL_PAYMENT = FIRST_REAL_CUSTOMER` · `REAL_CHARGES_MADE = 0`

## Part A / Stripe wiring (STEP 1–7)

### Audit (STEP 1)

| Item | Finding |
|---|---|
| Env vars (secrets) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Verify price env | `STRIPE_VERIFY_PRICE_ID_TEST`, `STRIPE_VERIFY_PRICE_ID_LIVE`, `STRIPE_VERIFY_PRODUCT_ID_*`, fallback `STRIPE_VERIFY_PRICE_ID` |
| Live gate | `NORO_STRIPE_LIVE_CHECKOUT_ENABLED` (default off) |
| Mode switch | Inferred from key prefix (`sk_test_` / `sk_live_`) — no historic `STRIPE_MODE` var |
| Catalog | `src/lib/noro-data/verify/catalog.ts` |
| Checkout | `/api/noro-data/billing/checkout` — `product: "verify"` → NORO Verify $39/mo |
| Webhook | `handleStripeWebhook` — grants Verify on `noro_product=verify` / `noro_verify_plan=verify`; cancel/unpaid clears paid entitlement |
| Free tier | Cookie `noro_verify_q` — 3 lifetime checks — **not Stripe** |
| Old Basic/Pro/Investor in Verify path | **NO** |

### Catalog

| Mode | Product | Price | Amount |
|---|---|---|---|
| TEST | `prod_VKxGi5AKSAeNIM` | `price_1UKHMSRqPdHqbYeAKhUPRKjS` | $39 / month |
| LIVE (operator-created) | `prod_VKx3DO0f7ZDKCS` | `price_1UKH9mRqPdHqbYeAxUNmQKJP` | $39 / month |

Code refuses LIVE price under a TEST key (`live_price_in_test`).

### Proofs (no money moved) — re-run 2026-09-27

- TEST price retrieve: active, `unit_amount=3900`, `recurring.interval=month`, product name **NORO Verify**
- TEST Checkout Session created unpaid: `cs_test_…`, `livemode=false`
- Idempotency: Customer create twice same `Idempotency-Key` → same `cus_…`
- LIVE price via TEST key: `resource_missing` (expected)
- Entitlement unit tests: grant 50 checks, duplicate webhook no double-grant, cancel clears paid — **9/9 pass**
- Refund path (code review): subscription cancel/unpaid/deleted → `applyVerifySubscription(paid:false)` clears `verifyPaid`; credit-pack `refundHold` exists for Data credits. `charge.refunded` not separately subscribed for Verify — first live refund proof deferred to a real event (same policy as payment).
- Failure handling: unpaid checkout sessions stay `not_paid` / open; declined-card path is Stripe Checkout UI (identical in live) — confirmed via unpaid session + existing test-mode billing patterns.
- Live dashboard account/payout/webhook “send test event”: **not executable here** (Stripe MCP auth timeout; no live secret in this env)

### Live env change (STEP 6) — **not applied**

```
LIVE_ENV_CHANGE_REQUIRED = YES (operator)
VARIABLE = STRIPE_SECRET_KEY (must be sk_live_…)
         + STRIPE_WEBHOOK_SECRET (live whsec)
         + STRIPE_VERIFY_PRICE_ID_LIVE=price_1UKH9mRqPdHqbYeAxUNmQKJP
         + STRIPE_VERIFY_PRODUCT_ID_LIVE=prod_VKx3DO0f7ZDKCS
         + NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true   # only when authorizing real customer checkout
OLD_VALUE_CLASS = test secrets / live checkout disabled by default
NEW_VALUE = price_1UKH9mRqPdHqbYeAxUNmQKJP (+ live keys + explicit enable flag)
DEPLOY_REQUIRED = YES
```

Live checkout remains **disabled** until `NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true` with live keys.

## Part G — Live Stripe proof source (launch-gate)

```
STRIPE_LIVE_PROOF = deferred to the first genuine customer payment (not a self-test)
BIG_LAUNCH_READY pre-launch bar = Stripe live-ready (Part A) confirmed — CODE_READY; dashboard/payout/live webhook test-event still operator-side
POST_LAUNCH milestone (separate) = first real customer payment observed
Do not conflate these two.
```

## Parts B–E — Prospects (contact-path tightened)

| Stage | Result |
|---|---|
| Longlist | **2506** real entries (`verify-longlist.jsonl`) |
| Sources used | a16z, Index, Accel, Sequoia, Greylock, GC, Founders Fund portfolio pages; GLEIF keyword filters |
| Sources excluded | YC directory (robots disallow), LinkedIn/TikTok, GC `/list` |
| Contact-path rule | Published `contact` / `contact-us` / `contact-sales` only; **about/team pages dropped** |
| Top ranked w/ verified contact | **54** (honest — will not pad to 100) |
| Top 10 full evidence | **10** — see `verify-top10.json` |

Prior pass had included about/team pages for a16z/Sequoia/Founders Fund; those were removed as not meeting the published-contact-channel rule.

## Part F — Send prerequisites

| Item | Status |
|---|---|
| Postal address | **NOT SUPPLIED** |
| DKIM mail-tester | **NOT CONFIRMED** in this loop |
| Send authorization | **NONE** |

## Final report block

```
CURRENT_STRIPE_MODE = test (sk_test_ present)
TEST_VERIFY_PRICE_ID = price_1UKHMSRqPdHqbYeAKhUPRKjS
LIVE_VERIFY_PRODUCT_ID = prod_VKx3DO0f7ZDKCS
LIVE_VERIFY_PRICE_ID = price_1UKH9mRqPdHqbYeAxUNmQKJP
CHECKOUT_PRODUCT = NORO Verify
CHECKOUT_AMOUNT = 3900 cents
CHECKOUT_INTERVAL = month
FREE_ENTITLEMENT = 3 lifetime checks (cookie; not Stripe)
PAID_ENTITLEMENT = verifyPaid + 50 checks / billing period
OLD_PRODUCTS_REFERENCED_BY_VERIFY = NO
TEST_CHECKOUT_PROVEN = YES (unpaid cs_test session)
WEBHOOK_PROVEN = YES (unit: signature + grant/idempotent/cancel; live dashboard test-event NOT run — no live access)
ENTITLEMENT_PROVEN = YES (unit)
LIVE_CONFIG_READY = CODE_READY / DASHBOARD_UNVERIFIED / LIVE_CHECKOUT_FLAG_OFF
LIVE_ENV_UPDATED = NO
DEPLOYED = NO
REAL_CHARGES_MADE = 0
FIRST_REAL_PAYMENT_POLICY = FIRST_REAL_CUSTOMER
SELF_CHARGE_MADE = NO

STRIPE_LIVE_READY = NO — blockers: (1) no live key in this env to verify dashboard/payout/live webhook test-event (2) NORO_STRIPE_LIVE_CHECKOUT_ENABLED remains false by design
LONGLIST_COUNT = 2506
SOURCES_USED = VC public portfolio pages + GLEIF public API
SOURCES_EXCLUDED_FOR_RIGHTS = YC companies directory (robots), LinkedIn/TikTok, GC /list
TOP_100_RANKED = 54 (contact-path filtered + HTTP-verified; not padded)
EXCLUDED_FOR_NO_CONTACT_PATH = 2452
TOP_10_FULL_RECORDS = reports/noro-data/verify-top10.json
SEND_PREREQUISITES: POSTAL_ADDRESS = not supplied / DKIM_CONFIRMED = no / SEND_AUTHORIZATION = none
BLOCKERS = postal address; DKIM confirmation; live Stripe dashboard verification; send auth
NEXT_OPERATOR_DECISION_REQUIRED = Review the top 10 + outreach angles; supply postal address and confirm DKIM status; authorize sending to however many of the 10 you're comfortable with — not necessarily all at once; optionally authorize live env + NORO_STRIPE_LIVE_CHECKOUT_ENABLED for first real customer only
```
