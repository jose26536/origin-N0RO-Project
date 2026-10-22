# Marketplace launch approvals register

**Release candidate:** `marketplace-rc1` → commit `bcb5db4` · branch `cursor/registry-recovery-pipeline-1859` · PR #73  
**Rule:** Any approval not recorded below is treated as **not granted**. Do not execute the blocked step.

| ID | Decision | Status | Approver (name) | Date (Africa/Casablanca) | Scope / notes |
|---|---|---|---|---|---|
| A1 | Stripe test webhook endpoint + signing secret for **staging** | PENDING | | | Blocks Stage 1 real-endpoint webhook tests |
| A2-S | `externalRef` additive DDL authorized for **staging** | PENDING | | | Staging DB only; rehearse on copy first |
| A2-P | `externalRef` additive DDL authorized for **production** | PENDING | | | Separate from staging; never apply without this row |
| A3 | Deployment authorized for **staging** | PENDING | | | Includes creating/provisioning staging app if needed |
| A4 | Deployment authorized for **production** (after Stage 1 PASS) | PENDING | | | Blocks Stage 2 deploy |
| A5 | Open seller uploads to invited pilot cohort | PENDING | | | List names + count in notes when approved |
| A6 | Open buyer checkout in Stripe **test mode** to pilot cohort | PENDING | | | Blocks Stage 3 |
| A7 | Enable **live** Stripe payments | PENDING | | | Requires legal, financial, tax review — Stage 4 new loop |
| A8 | Payout provider selected/contracted + finance ledger review | PENDING | | | Blocks any payout implementation |
| A9 | Seller terms, buyer terms, privacy notice, rights-declaration wording (legal) | PENDING | | | Blocks public marketing of pilot as “open marketplace” |
| A10 | Authorized production dual-session IDOR + volume restart drill | PENDING | | | Time window + rollback owner required |
| SUP | Support contact owner for sellers/buyers | PENDING | | | Name + channel in notes |

## How to record an approval

Append to the row: Status=`APPROVED`, Approver full name, date, and scope (environment, cohort list, or time window). Example:

```text
A3 | APPROVED | Ada Operator | 2026-10-23 | Deploy marketplace-rc1 to fly app n0ro-mp-staging only
```

## Explicit non-approvals

- Live payments (A7) and payouts (A8) are **not** started by this launch loop.
- Tag `marketplace-rc1` is local only until a human authorizes `git push origin marketplace-rc1`.

## Agent check (2026-10-22 Africa/Casablanca)

Phase 1 local hardening completed. Phase 2 staging **not started**: A1, A2-S, and A3 remain **PENDING** (not YES/APPROVED). No staging or production commands were executed beyond read-only `fly apps list` in prior loops.
