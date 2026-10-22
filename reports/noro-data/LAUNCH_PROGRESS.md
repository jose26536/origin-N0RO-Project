# Marketplace launch progress

**RC freeze:** `marketplace-rc1` @ `bcb5db4`  
**Branch tip (local hardening):** see latest commit on `cursor/registry-recovery-pipeline-1859` · PR #73  
**Updated:** 2026-10-22 (Africa/Casablanca)

Legend: NOT STARTED | IN PROGRESS | PASS | BLOCKED | APPROVAL NEEDED

## Phase 1 — Local hardening (2026-10-22)

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| L1 | Full marketplace suite | PASS | LOCAL: `# tests 59` `# pass 59` `# fail 0` | eng | — |
| L2 | eslint / tsc / build | PASS | LOCAL: eslint 0 · tsc 0 · `npm run build` ok | eng | — |
| L3 | Playwright UI states + screens | PASS | LOCAL: 5/5 tests; `reports/noro-data/screens/*.png` | eng | — |
| L4 | Section 8 + fake Stripe signer | PASS | LOCAL: `stripe-signed-e2e.test.ts` + `launch-e2e.test.ts` | eng | — |
| L5 | CSV parser fuzz | PASS | LOCAL: `csv-fuzz.test.ts` (10 cases) | eng | — |
| L6 | Route auth / rate-limit / leakage | PASS | LOCAL: `routes-hardening.test.ts` + security-matrix | eng | — |
| L7 | Staging deploy dry-run (no network) | PASS | LOCAL: `node scripts/marketplace-staging-dry-run.mjs --check-approvals` | eng | — |

### LOCAL evidence — suite

```text
$ node --import tsx --test src/lib/noro-data/marketplace/*.test.ts
# tests 59  # pass 59  # fail 0

$ PLAYWRIGHT_BASE_URL=http://127.0.0.1:3011 npx playwright test -c playwright.marketplace.config.ts
# 5 passed
```

Screenshots (LOCAL): `01-access-gate.png` … `07-seller-not-approved.png` under `reports/noro-data/screens/`.

### LOCAL evidence — staging dry-run command list

`node scripts/marketplace-staging-dry-run.mjs --check-approvals` prints (not executed):

1. `fly apps create n0ro-mp-staging`
2. `fly volumes create n0ro_mp_staging_data --app n0ro-mp-staging --region lhr --size 10`
3. `fly secrets set -a n0ro-mp-staging …` (purchases/uploads off)
4. Optional secrets (DATABASE_URL / webhook) — values redacted
5. Staging DDL apply + rollback SQL (A2-S)
6. `fly deploy -a n0ro-mp-staging …`
7. curl health/catalog/webhook status checks
8. `fly machine restart <MACHINE_ID> -a n0ro-mp-staging`

Gate result: **BLOCKED** — A3 is PENDING.

## Approvals register

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| AR | `LAUNCH_APPROVALS.md` A1–A10 + SUP | PASS (file) | All still PENDING (not YES) | human | Record YES to unlock Stage 1 |

## Stage 1 — Staging verification

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| S1.1 | Staging Fly app | APPROVAL NEEDED | PRODUCTION read-only: only `n0ro` exists | ops | **A3** |
| S1.2 | Staging `externalRef` DDL | APPROVAL NEEDED | Migration ready; dry-run lists SQL | ops | **A2-S** |
| S1.3 | Deploy RC to staging | APPROVAL NEEDED | Dry-run lists deploy | ops | **A3** |
| S1.4 | Staging route/health/flags | BLOCKED | No staging host | eng | After A3 |
| S1.5 | Stripe test webhook on staging | APPROVAL NEEDED | Local HMAC proven; real endpoint needs A1 | ops | **A1** + A3 |
| S1.6 | Section 8 E2E on staging | BLOCKED | LOCAL PASS only | eng | After A3 |
| S1.7 | Staging dual-session IDOR | BLOCKED | LOCAL PASS only | eng | After A3 |
| S1.8 | Staging restart + checksums | BLOCKED | — | eng | After A3 |
| S1.X | Stage 1 exit | BLOCKED | No P0/P1 locally; staging unavailable | — | A1, A2-S, A3 |

## Stages 2–4

| Stage | Status | Notes |
|---|---|---|
| Stage 2 Closed pilot | NOT STARTED | Needs Stage 1 PASS + A4 + A5 |
| Stage 3 Stripe test beta | NOT STARTED | Needs Stage 2 exit + A6 |
| Stage 4 Live payments/payouts | NOT STARTED | Needs A7 + A8; prep docs only |

## Open approvals — what they unlock / prepared / risk

| ID | Unlocks | Prepared | Risk without it |
|---|---|---|---|
| **A3** | Create/deploy `n0ro-mp-staging`, route checks, restart drill | Dry-run script + provision plan | Cannot claim Stage 1 / staging verification |
| **A2-S** | Staging `externalRef` DDL | Migration SQL + rollback in dry-run | Stripe metadata externalRef path incomplete on staging |
| **A1** | Real Stripe test webhook on staging | Local signed webhook E2E green | Only unit HMAC; not the live endpoint |
| A4 | Production deploy | `PRODUCTION_RUNBOOK.md` | No prod rollout |
| A5 | Pilot seller allowlist | Ops runbook | No invited sellers |
| A6 | Stripe test buyer cohort | Commerce modes in code | No public beta checkout |
| A7/A8 | Live pay + payouts | Stage 4 design docs only | Correct — must not start |
| A9/SUP | Legal wording + support owner | Placeholders in approvals | External messaging blocked |
| A10 | Prod IDOR/restart | Ops runbook | No prod drills |

## Launch status

**Not ready. Not launched.** Stage 1 blocked on PENDING approvals. Production uploads and live payments remain disabled. No PRODUCTION mutations this loop.
