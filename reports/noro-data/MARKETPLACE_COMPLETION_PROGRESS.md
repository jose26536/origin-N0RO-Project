# Marketplace completion progress (PR #73)

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P1 | Deny-by-default seller approval | DONE | policy + admin verify |
| P2 | Withdraw/delete/takedown + revoke | DONE | lifecycle + security-matrix |
| P3 | Quotas + rate limits | DONE | policy + rate-limit |
| P4 | Purchases default off; live rejected | DONE | commerce |
| P5 | Two-account isolation (local) | DONE | security-matrix.test.ts |
| P6 | Ops docs + dashboard | DONE | MARKETPLACE_OPS.md |
| P7 | Prod `externalRef` inspect | DONE (absent) | Fly read-only; DDL prepared, not applied |
| P8 | Local recovery/restart fixture | DONE | recovery.test.ts |
| P9 | Signed Stripe test webhook | DONE | webhook.ts + tests + route |
| P10 | Expanded role/IDOR matrix | DONE | security-matrix.test.ts |
| P11 | Health/cleanup/sales ledger | DONE | health route, cleanup.ts; payouts N/A |
| P12 | Full local acceptance gate | DONE | 37 marketplace tests pass; eslint clean; build OK |
| P13 | Final commit + push | IN PROGRESS | |

## Production safety

Uploads closed, purchases disabled, no deploy/DDL/restart without auth.

## External gates remaining

1. Authorize `externalRef` DDL apply
2. Deploy PR code
3. Configure Stripe test webhook secret + Dashboard endpoint
4. Invite sellers / optionally open uploads
5. Payout provider (not built)
6. Prod dual-session IDOR + volume restart (auth required)
