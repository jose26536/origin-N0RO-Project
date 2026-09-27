# NORO Verify — PUBLIC LAUNCH STATUS

Updated: 2026-09-27 (post-redeploy)

## Production

| Item | Value |
|---|---|
| PUBLIC_URL | https://n0ro.com/verify |
| DEPLOYED_SHA | `9fe5041` |
| FLY_IMAGE | `n0ro:deployment-01M3J2R0TPBG95RMAGA4NBWTG4` (v39) |
| LAUNCH_STATUS | **LIVE** |
| PROD_SMOKE | `/verify` 200; `/robots.txt` + `/sitemap.xml` 200; POST NVIDIA → OFFICIAL_SOURCE |
| STRIPE_LIVE_CHECKOUT | OFF (gated) — free traction unblocked |

PR #52 → main: MERGED. PR #53 (discoverability + traction packs) → main: MERGED. PR #51 Stage B polish remains OPEN / not required for public `/verify`.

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
| CHANNELS_USED | Production deploy; homepage CTA/nav → Verify; robots/sitemap live; launch copy packaged |
| CHANNELS_PENDING_OPERATOR | X / LinkedIn / Indie Hackers / HN Show HN — copy in `VERIFY_CHANNEL_POSTS.md` |
| REAL_VISITORS | Fly request logs + `verify.*` action logs — do not invent |
| SIGNUPS | 0 recorded (free path is cookie-based, no signup wall) |
| ACTIVATED_USERS | Smoke + agent checks only so far |
| COMPANY_CHECKS | Production API proven (NVIDIA OFFICIAL_SOURCE) |
| RETURNING_USERS | Not yet measured |
| DEMO_REQUESTS | 0 |
| OUTREACH_REPLIES | 0 (no outreach sent) |
| PAYMENT_INTENT | 0 |
| FIRST_PAID_CUSTOMER | none — `FIRST_REAL_PAYMENT = FIRST_REAL_CUSTOMER` |
| VERIFY_ACTION_LOGS | Live (`verify.profile`, `verify.paywall`, …) |

## Blockers / next

```
TOP_BLOCKERS =
  1. Operator must post launch copy (VERIFY_CHANNEL_POSTS.md)
  2. Postal address + DKIM + send authorization still block outbound email
  3. Contact-form outreach needs explicit AUTHORIZE TOP_20 CONTACT FORMS

NEXT_ACTIONS =
  1. Operator posts channel blurbs
  2. Operator authorizes TOP_20 (or subset)
  3. Watch Fly logs for verify.* actions
  4. Flip NORO_STRIPE_LIVE_CHECKOUT_ENABLED only for first real customer
```
