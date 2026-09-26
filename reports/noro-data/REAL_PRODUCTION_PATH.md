# NORO Data — Real Production Path Status

Recorded 2026-09-26. Production: Fly `n0ro` **v37** `deployment-01M3FB0602DA1DC91FA0NT6S8Y`.
GitHub `main` @ `1679ddc` (PR #49 merged via ff-push).

## Stage 1–3 — COMPLETE (live)

| Item | Result |
|---|---|
| PR #48 | Not merged (unsafe stack) |
| PR #49 | **MERGED to main** + **deployed to Fly** |
| Pre-deploy | v36 `deployment-01M2XKF0864675SJMECF20ZSHB` |
| Deployed | v37 `deployment-01M3FB0602DA1DC91FA0NT6S8Y` @ commit `1679ddc` |
| `/unsubscribe` | **200** (was 404) |
| Valid token | “You are unsubscribed” → second hit “Already unsubscribed” |
| Invalid/tampered/plain-email | fail closed (no suppression) |
| Durable tables | `NoroDataSuppression`, `NoroDataUnsubscribeToken` present after boot SQL |
| Survives restart | suppression count=1 after `fly machine restart` |
| Request-id | client UUID echoed in body + `x-request-id` on fx/leads/ask |

## Stages 4–10

| Stage | Status |
|---|---|
| 4 Brain | Ask path PRODUCTION_PROVEN; full Objective Brain OFF_PROD — see `docs/noro-data/BRAIN_PRODUCTION_PATH.md` |
| 5 Leads | PRODUCTION_PROVEN on v37 (STORE_HIT) |
| 6 Real contact | **NO** — needs explicit paid enrich auth |
| 7 Isolation | LIVE_PROVEN on v37 (watchlists) |
| 8 Billing live | TEST only — needs live-money auth |
| 9 Auth E2E | PRODUCTION_PROVEN on v37 |
| 10 Outreach | BLOCKED — postal + seed auth (unsub now live) |

## Operator walls remaining

1. Real postal address
2. Explicit seed-send authorization
3. Explicit paid enrich authorization (REAL_CONTACT)
4. Explicit live Stripe authorization
5. Dedicated full Brain PR approval (Ask already live)
