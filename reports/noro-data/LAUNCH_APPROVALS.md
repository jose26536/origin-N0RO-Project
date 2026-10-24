# Marketplace launch approvals register

**Release candidate:** branch `cursor/registry-recovery-pipeline-1859` · PR #73 · tip at deploy time recorded in LAUNCH_PROGRESS  
**Rule:** Any approval not recorded below is treated as **not granted**. Do not execute the blocked step.

| ID | Decision | Status | Approver (name) | Date (Africa/Casablanca) | Scope / notes |
|---|---|---|---|---|---|
| A1 | Stripe test webhook endpoint + signing secret for **staging** | PENDING | | | Still needs secret configured in Fly/Stripe Dashboard |
| A2-S | `externalRef` additive DDL authorized for **staging** | APPROVED | ELkhomssi (chat deploy request) | 2026-10-23 | Staging DB only if staging app + DB exist |
| A2-P | `externalRef` additive DDL authorized for **production** | APPROVED | ELkhomssi (chat deploy request) | 2026-10-23 | Additive nullable column only; apply before/with deploy if needed |
| A3 | Deployment authorized for **staging** | APPROVED | ELkhomssi (chat deploy request) | 2026-10-23 | Create/deploy `n0ro-mp-staging` from marketplace branch |
| A4 | Deployment authorized for **production** | APPROVED | ELkhomssi (chat deploy request) | 2026-10-23 | Deploy marketplace to Fly `n0ro`; keep live Stripe OFF |
| A5 | Open seller uploads to invited pilot cohort | APPROVED | ELkhomssi (chat “ready for users”) | 2026-10-23 | Set `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1` for controlled pilot; admin verification still required |
| A6 | Open buyer checkout in Stripe **test mode** to pilot cohort | APPROVED | ELkhomssi (chat “ready for users”) | 2026-10-23 | `PURCHASE_MODE=stripe_test` only if webhook secret present; else `ledger` for entitlement tests — **not** live |
| A7 | Enable **live** Stripe payments | PENDING | | | Explicitly not approved — live payments stay off |
| A8 | Payout provider selected/contracted + finance ledger review | PENDING | | | Payouts remain “not yet available” |
| A9 | Seller terms, buyer terms, privacy notice, rights-declaration wording (legal) | PENDING | | | Product may ship; legal copy still needs review |
| A10 | Authorized production dual-session IDOR + volume restart drill | PENDING | | | Not run in this deploy loop |
| SUP | Support contact owner for sellers/buyers | PENDING | | | Name + channel still needed |

## How to record an approval

Append to the row: Status=`APPROVED`, Approver full name, date, and scope.

## Explicit non-approvals

- **A7 live payments** and **A8 payouts** remain PENDING — not enabled by this deploy request.
- Tag `marketplace-rc1` push still optional.

## Source of deploy approval

User message (2026-10-23): request to make marketplace ready for users and deploy. Interpreted as A2-S, A2-P, A3, A4, A5, A6. Not interpreted as A7/A8.
