# Marketplace launch progress

**RC:** `marketplace-rc1` @ `bcb5db4`  
**Branch:** `cursor/registry-recovery-pipeline-1859` · PR #73  
**Updated:** 2026-10-22 (Africa/Casablanca)

Legend: NOT STARTED | IN PROGRESS | PASS | BLOCKED | APPROVAL NEEDED

## Section 1 — Bootstrap / freeze

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| F1 | HEAD is `bcb5db4` / PR #73 tip | PASS | LOCAL: `git rev-parse HEAD` = `bcb5db4d26767fbe572e2150373a850fc54b6caf` | eng | — |
| F2 | Marketplace suite 42/42 | PASS | LOCAL: `node --import tsx --test src/lib/noro-data/marketplace/*.test.ts` → `# pass 42` `# fail 0` | eng | — |
| F3 | eslint / tsc / build | PASS | LOCAL: eslint 0 · tsc 0 · `npm run build` Compiled successfully | eng | — |
| F4 | Local tag `marketplace-rc1` | PASS | LOCAL: `git tag marketplace-rc1 bcb5db4` (not pushed) | eng | Push tag only if approved |

## Approvals register

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| AR | `LAUNCH_APPROVALS.md` A1–A10 + SUP | PASS | File created; all PENDING | eng / human | Humans record approvals |

## Stage 1 — Staging verification

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| S1.1 | Staging Fly app provisioned | APPROVAL NEEDED | LOCAL/PRODUCTION read-only: `fly apps list` shows `n0ro` (prod) only; no marketplace staging app | ops | Need A3 to create e.g. `n0ro-mp-staging` |
| S1.2 | Apply `externalRef` DDL on staging | APPROVAL NEEDED | Migration file ready in repo; not applied | ops | A2-S |
| S1.3 | Deploy RC to staging | APPROVAL NEEDED | — | ops | A3 |
| S1.4 | Staging route/health/flags check | BLOCKED | Depends S1.1–S1.3 | eng | After A3 deploy |
| S1.5 | Stripe test webhook on staging | APPROVAL NEEDED | — | ops | A1 + A3 |
| S1.6 | Staging E2E script (section 8) | IN PROGRESS | LOCAL rehearsal: `launch-e2e.test.ts` (see below) | eng | Re-run against staging after A3 |
| S1.7 | Staging dual-session IDOR | IN PROGRESS | LOCAL: security-matrix + launch-e2e IDOR cells | eng | Re-run on staging after A3 |
| S1.8 | Staging restart + checksums | BLOCKED | LOCAL recovery suite exists; staging machine restart needs A3 | eng | After staging exists |
| S1.X | Stage 1 exit criteria | BLOCKED | Open P0/P1 none locally; staging not available | — | Approvals A1, A2-S, A3 |

## Stage 2 — Closed pilot

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| S2.1 | Production runbook written | PASS | LOCAL: `PRODUCTION_RUNBOOK.md` | eng | A4 before execute |
| S2.2 | Prod DDL + deploy + post-checks | APPROVAL NEEDED | — | ops | A4 (+ A2-P for DDL) |
| S2.3 | Allowlist-only pilot sellers (A5) | APPROVAL NEEDED | — | ops/product | A5 cohort list |
| S2.4 | Rights review process | IN PROGRESS | Ops runbook + checklist | admin | A9 for legal wording |
| S2.5 | Daily monitoring defined | PASS | LOCAL: `OPERATIONS_RUNBOOK.md` alert thresholds | ops | Wire monitors when staging/prod live |
| S2.X | Stage 2 exit / sign-off | NOT STARTED | — | — | After pilot window |

## Stage 3 — Stripe test public beta

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| S3.* | All stage 3 items | NOT STARTED | — | — | Requires Stage 2 sign-off + A6 |

## Stage 4 — Live payments / payouts

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| S4.prep | Prep docs only (no execute) | PASS | LOCAL: `STAGE4_PAYOUT_DESIGN.md`, `DISPUTE_CHARGEBACK_RUNBOOK.md` | eng | A7 + A8 to start new loop |
| S4.exec | Live payments / payouts | NOT STARTED | Explicitly out of this loop | — | New loop when A7+A8 recorded |

## Operations (section 7)

| ID | Item | Status | Evidence | Owner | Next action |
|---|---|---|---|---|---|
| O1 | Operations runbook | PASS | `OPERATIONS_RUNBOOK.md` | eng | — |
| O2 | Alert thresholds | PASS | Same file | ops | Configure in monitoring stack |
| O3 | Support path owner | APPROVAL NEEDED | SUP row in approvals | human | Name owner |
| O4 | Prod IDOR + restart | APPROVAL NEEDED | — | security | A10 |

---

## Stage appendices

### Freeze evidence — 2026-10-22 (Africa/Casablanca) — LOCAL

```text
Branch: cursor/registry-recovery-pipeline-1859
HEAD:   bcb5db4d26767fbe572e2150373a850fc54b6caf
Tag:    marketplace-rc1 (local only)

$ node --import tsx --test src/lib/noro-data/marketplace/*.test.ts
# tests 42  # pass 42  # fail 0

$ npx eslint …marketplace… --max-warnings 0   # exit 0
$ npx tsc --noEmit                            # exit 0
$ npm run build                               # Compiled successfully; exit 0

$ fly apps list  (read-only)
# n0ro deployed (PRODUCTION). No marketplace staging app present.
```

### Approvals used this stage

None. All A1–A10 PENDING.

### Remaining blockers (exact decision needed)

1. **A3** — Authorize creation/deploy of a staging Fly app (suggested name `n0ro-mp-staging`) from `marketplace-rc1`. Unlocks S1.1–S1.8. Risk without it: cannot claim staging verification.
2. **A2-S** — Authorize staging `externalRef` DDL. Unlocks migration rehearsal. Risk without it: purchase external refs may fail on staging if Stripe metadata path is used.
3. **A1** — Configure Stripe test webhook + secret for staging. Unlocks real webhook acceptance tests. Risk without it: only local HMAC unit tests prove the code path.
4. **A9 / SUP** — Legal wording + support owner before any external seller invite messaging.

**Launch status:** not launched. Stage 2/3/4 not started pending approvals and Stage 1 PASS.
