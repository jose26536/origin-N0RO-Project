# N0RO v94 — PRODUCTION synthetic seller→buyer pilot

**Date:** 2026-10-23 (Africa/Casablanca)  
**Environment:** PRODUCTION `https://n0ro.com` · app `n0ro` v94  
**Kind:** SYNTHETIC fixtures only — not real commercial inventory  
**Result:** Seller→buyer ledger journey **PASSED** (API). Browser email/password sign-in **PASSED**. Google Sign-In **NOT RUN** (no OAuth test credentials).  
**Commercial readiness claim:** **NOT MADE** — Stripe test webhook, legal (A9), payouts (A8), and live payments (A7) remain open.

Full machine-readable evidence: `PILOT_E2E_EVIDENCE.json`, `PILOT_EXTRA_CHECKS.json`, `PILOT_BOOTSTRAP_IDS.json`.

## Accounts (synthetic)

| Role | Email | Account ID |
|---|---|---|
| Admin (operator-key actions) | `synth.pilot.admin.5325f9@noro-pilot.test` | `acct_093baff1e2047b04` |
| Seller A | `synth.pilot.sellerA.5325f9@noro-pilot.test` | `acct_b5b4b3a81a00676e` |
| Seller B | `synth.pilot.sellerB.5325f9@noro-pilot.test` | `acct_63675bb1d443edd5` |
| Buyer | `synth.pilot.buyer.5325f9@noro-pilot.test` | `acct_d3dce5b4a7c40ec1` |

## Dataset

| Field | Value |
|---|---|
| Dataset ID | `mds_fbd66dd9b0a9e926` |
| Title | `[SYNTHETIC PILOT 5325f9] Fake Companies Fixture — DO NOT TREAT AS REAL` |
| Rows | 3 (synthetic CSV) |
| Price | 500 cents |
| Purchase ID | `mpur_313271c55c7c1516` |
| Final lifecycle | **WITHDRAWN** (removed from public catalog) |

## Stage results (PRODUCTION)

| Stage | Status | Evidence |
|---|---|---|
| Health before | PASS | `purchaseMode=ledger`, uploads open, blockers `[]` |
| Signup ×4 | PASS | account IDs above |
| Seller/buyer profiles | PASS | sellers start `UNVERIFIED` |
| Admin self-elevate blocked | INFO/PASS | role=`admin` rejected; operator key used |
| Verify sellers A/B | PASS | `VERIFIED` |
| Draft + import + quality + product + rights + evidence | PASS | dataset `mds_fbd66dd9b0a9e926`, quality `PASS` |
| Self-approve blocked | PASS | HTTP 403 `forbidden` |
| Admin approve + publish | PASS | legal `APPROVED`, status `PUBLISHED` |
| Buyer catalog find | PASS | `checkoutPriceCents=500` |
| Ledger purchase | PASS | `COMPLETED`, `amountCents=500`, mode ledger |
| Download grant + download | PASS | grant TTL 300s; download HTTP 200 |
| Seller B IDOR | PASS | foreign dataset not in B inventory; download 403 `purchase_required` |
| Reject seller B | PASS | `REJECTED` |
| Unapproved upload denied | PASS | `seller_not_approved` |
| Withdraw + revoke | PASS | download `dataset_unavailable`; catalog no longer lists ID |
| Seller sales / payouts | PASS | `payoutStatus=not_integrated`; note says payouts not available |
| Health after | PASS | still `ledger`, not live |
| Email/password API sign-in | PASS | buyer `acct_d3dce5b4a7c40ec1` |
| Email/password **browser** sign-in | PASS | Playwright → screenshot `screens/08-prod-buyer-signin.png` |
| Google Sign-In | NOT RUN | No Google OAuth test credentials in environment |
| Synthetic cleared from catalog | PASS | `PILOT_EXTRA_CHECKS.json` → `syntheticStillInCatalog: 0` |

## Safety checks

- No live Stripe mode (`purchaseMode` remained `ledger`).
- No payout promised (`payoutStatus: not_integrated`).
- Synthetic listing withdrawn after test — not left as public inventory.
- Operator key used only for admin verify/review; not committed; remote temp file deleted.

## Not commercially ready yet

Still required before any “commercially ready” claim:

1. Stripe **test** webhook secret + mode switch (A1) if card-test checkout is required  
2. Legal wording review (A9)  
3. Payout provider (A8) — explicitly not available  
4. Live payments (A7) — must stay off until separate approval  
5. Google Sign-In browser proof with dedicated test OAuth client (optional for email-password pilot)
