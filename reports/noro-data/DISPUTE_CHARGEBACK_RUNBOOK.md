# Dispute and chargeback runbook (PREPARE ONLY)

**Status:** Process draft. Live chargebacks require Stage 4 (A7). Stripe **test-mode** disputes can be rehearsed after A1+A6.

## Principles

- Buyer download access follows entitlement status, not card dispute state alone.
- Prefer revoke → investigate → restore over leaving access open during fraud review.
- Preserve audit trail; never delete purchase or audit rows.

## Test-mode rehearsal (Stage 3)

1. Complete a Stripe test checkout + webhook entitlement.
2. Issue a test refund via Stripe Dashboard / API.
3. Confirm marketplace webhook (or fulfill `refunded`) sets purchase `REFUNDED`, ledger refundedGross increases, download denied.
4. Record LOCAL/STAGING evidence in `LAUNCH_PROGRESS.md`.

## Live dispute (only after A7)

| Step | Owner | Action |
|---|---|---|
| 1 Detect | ops | Stripe dispute webhook / Dashboard alert |
| 2 Contain | admin | If fraud suspected: takedown listing and/or revoke buyer entitlement |
| 3 Evidence | support | Collect listing metadata, rights attestation, download audit, IP/time |
| 4 Respond | finance/legal | Submit evidence pack in Stripe within deadline |
| 5 Settle | finance | On loss: clawback from seller payout (A8 rules); on win: restore per policy |
| 6 Postmortem | eng + ops | Append incident note; adjust alerts if needed |

## Contacts

Named in `LAUNCH_APPROVALS.md` (**SUP**, finance for A8). Until filled, escalate to the on-call operator who owns Fly `n0ro`.
