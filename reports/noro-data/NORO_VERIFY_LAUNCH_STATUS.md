# NORO Verify — PUBLIC LAUNCH STATUS

Updated: 2026-09-27 (traction follow-up)

## Production

| Item | Value |
|---|---|
| PUBLIC_URL | https://n0ro.com/verify |
| DEPLOYED_SHA | pending redeploy for robots/sitemap + verify action logs |
| FLY_IMAGE | `n0ro:deployment-01M3J262K196SK70031K2Y7MTX` (v38) until redeploy |
| LAUNCH_STATUS | **LIVE** |
| PROD_SMOKE | `/verify` HTTP 200; POST NVIDIA/Apple → OFFICIAL_SOURCE; Stripe ambiguous; WeWork LAPSED |
| STRIPE_LIVE_CHECKOUT | OFF (gated) — free traction unblocked |
| robots.txt / sitemap.xml | **404 on prod until redeploy** — shipped in this batch |

PR #52 → main: MERGED. PR #51 (stacked Stage B polish) remains OPEN / not required for public `/verify`.

## Testers / outreach packaging

| Metric | Value |
|---|---|
| TESTERS_FOUND | **100** |
| TOP_20_READY | 20 — paste pack in `VERIFY_TOP20_AUTH_BATCH.md` |
| CONTACTABLE_NOW | 100 (HTTP-verified published contact paths) |
| EXPECTED_CHANNEL | published contact forms (100) |
| OUTREACH | **NOT SENT** — awaiting `AUTHORIZE TOP_20 CONTACT FORMS` (or subset). Email still blocked (postal/DKIM/send auth). |
| CHANNEL_POSTS | Ready in `VERIFY_CHANNEL_POSTS.md` — operator must publish |

## Traction (honest — no fabrication)

| Metric | Value |
|---|---|
| CHANNELS_USED | Production deploy; homepage CTA/nav → Verify; launch copy packaged; tester list ready |
| CHANNELS_PENDING_OPERATOR | X / LinkedIn / Indie Hackers / HN Show HN — copy in `VERIFY_CHANNEL_POSTS.md` |
| REAL_VISITORS | Fly request logs only — do not invent |
| SIGNUPS | 0 recorded (free path is cookie-based, no signup wall) |
| ACTIVATED_USERS | Smoke + agent checks only so far |
| COMPANY_CHECKS | Production API proven (NVIDIA, Apple, Stripe ambiguous, WeWork LAPSED) |
| RETURNING_USERS | Not yet measured |
| DEMO_REQUESTS | 0 |
| OUTREACH_REPLIES | 0 (no outreach sent) |
| PAYMENT_INTENT | 0 |
| FIRST_PAID_CUSTOMER | none — `FIRST_REAL_PAYMENT = FIRST_REAL_CUSTOMER` |
| VERIFY_ACTION_LOGS | Wired via `logRequest` actions (`verify.profile`, `verify.paywall`, …) — live after redeploy |

## Blockers / next

```
TOP_BLOCKERS =
  1. Operator must post launch copy (VERIFY_CHANNEL_POSTS.md)
  2. Postal address + DKIM + send authorization still block outbound email
  3. Contact-form outreach needs explicit AUTHORIZE TOP_20 CONTACT FORMS
  4. Redeploy for robots.txt + sitemap.xml + verify action logs

NEXT_ACTIONS =
  1. Redeploy Fly with discoverability + logging
  2. Operator posts channel blurbs
  3. Operator authorizes TOP_20 (or subset)
  4. Watch Fly logs for verify.* actions
  5. Flip NORO_STRIPE_LIVE_CHECKOUT_ENABLED only for first real customer
```
