# Stage 4 — payout design (PREPARE ONLY — do not implement)

**Status:** Draft for finance/legal review. Execution requires **A7** (live payments) and **A8** (payout provider) in `LAUNCH_APPROVALS.md`.  
**RC context:** `marketplace-rc1` @ `bcb5db4`. Current product shows `payoutStatus: not_integrated` and “Payouts are not yet available.”

## Goals

- Transfer seller net proceeds after platform fee, on a defined schedule.
- Survive refunds, chargebacks, and disputes with clawback rules.
- Keep tax/KYC obligations outside the application until a contracted provider owns them.

## Proposed design (not approved)

| Topic | Proposal (pending A8) | Open question |
|---|---|---|
| Provider | TBD (Stripe Connect / Wise / bank transfer) | Contract + KYC ownership |
| Frequency | Weekly or monthly settlement batch | Cash-flow vs ops load |
| Minimum threshold | e.g. 50 USD equivalent | Currency for small sellers |
| Fee disclosure | Platform fee = existing `noroBps`; payout fee separate if any | Show in seller sales UI |
| Tax handling | Provider 1099/local equivalent; NORO not tax advisor | Legal (A9) |
| Refund clawback | Deduct from next payout; invoice if negative | Finance |
| Dispute hold | Freeze net for disputed orders until closed | Finance + support |
| Ledger | Application ledger remains source of truth for marketplace shares; provider balance reconciled weekly | Finance review of `sellerSalesReport.ledger` |

## Prerequisites before any code

1. A7 + A8 recorded with named approvers.
2. Live Stripe keys only in production secret store (never repo/logs).
3. Live webhook endpoint with signature verification, validated via Stripe CLI in **test** mode first.
4. Finance sign-off on reconciliation: sum(COMPLETED) − sum(REFUNDED) = provider transferable balance (modulo holds).

## Explicitly out of scope for this launch loop

Implementing Connect onboarding, payout jobs, or live charge capture.
