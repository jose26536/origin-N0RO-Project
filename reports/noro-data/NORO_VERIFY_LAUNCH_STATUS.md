# NORO Verify — PUBLIC LAUNCH STATUS

Updated: 2026-09-27

## Production

| Item | Value |
|---|---|
| PUBLIC_URL | https://n0ro.com/verify |
| DEPLOYED_SHA | `3d40f38` (merge of public-launch onto main) |
| FLY_IMAGE | `n0ro:deployment-01M3J262K196SK70031K2Y7MTX` (v38) |
| LAUNCH_STATUS | **LIVE** |
| PROD_SMOKE | `/verify` HTTP 200; POST NVIDIA/Apple → OFFICIAL_SOURCE profiles |
| STRIPE_LIVE_CHECKOUT | OFF (gated) — free traction unblocked |

PR #52 → main: MERGED. PR #51 (stacked Stage B polish) remains OPEN / not required for public `/verify`.

## Testers

| Metric | Value |
|---|---|
| TESTERS_FOUND | **100** |
| TOP_20_READY | 20 |
| CONTACTABLE_NOW | 100 (HTTP-verified published contact paths) |
| EXPECTED_CHANNEL | published contact forms (100) |
| OUTREACH | drafts in `verify-testers-outreach.md` — **not sent** (postal/DKIM/send auth outstanding for email; contact-form batch needs per-batch operator auth) |

## Traction (honest — no fabrication)

| Metric | Value |
|---|---|
| CHANNELS_USED | Production deploy; homepage CTA/nav → Verify; launch copy packaged; tester list ready |
| CHANNELS_PENDING_OPERATOR | X / LinkedIn / Indie Hackers / HN Show HN posts (copy in `NORO_VERIFY_PUBLIC_LAUNCH.md`) |
| REAL_VISITORS | Not instrumented yet beyond Fly request logs — do not invent |
| SIGNUPS | 0 recorded (free path is cookie-based, no signup wall) |
| ACTIVATED_USERS | Smoke + agent checks only so far |
| COMPANY_CHECKS | Production API proven (NVIDIA, Apple) |
| RETURNING_USERS | Not yet measured |
| DEMO_REQUESTS | 0 |
| OUTREACH_REPLIES | 0 (no outreach sent) |
| PAYMENT_INTENT | 0 |
| FIRST_PAID_CUSTOMER | none — `FIRST_REAL_PAYMENT = FIRST_REAL_CUSTOMER` |

## Blockers / next 48h

```
TOP_BLOCKERS =
  1. Operator must post launch copy on public channels (agent cannot post as brand without credentials/auth)
  2. Postal address + DKIM + send authorization still block outbound email
  3. Contact-form outreach needs explicit per-batch operator authorization
  4. Analytics for visitors/returning users not wired for Verify specifically

NEXT_48H_ACTIONS =
  1. Operator posts short launch blurb from NORO_VERIFY_PUBLIC_LAUNCH.md
  2. Operator authorizes TOP_20 contact-form batch (or supplies postal+DKIM+send auth for email)
  3. Watch Fly logs / request volume on /verify and /api/v1/verify
  4. Flip NORO_STRIPE_LIVE_CHECKOUT_ENABLED only when ready for first real customer
```
