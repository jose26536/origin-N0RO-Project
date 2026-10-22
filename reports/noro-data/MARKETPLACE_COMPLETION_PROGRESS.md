# Marketplace completion progress (PR #73)

**Branch:** `cursor/registry-recovery-pipeline-1859`
**Updated:** 2026-10-22 (Africa/Casablanca) — master loop acceptance evidence

Legend: NOT STARTED | IN PROGRESS | PASS | BLOCKED

## Requirement matrix (sections 3–8)

| ID | Requirement | Status | Evidence | Remaining / next |
|---|---|---|---|---|
| S3.1 | Invitation + admin approval (auditor + timestamp) | PASS | `acceptance.test.ts` invite/verify audit | — |
| S3.2 | Onboarding + rights declarations gate | PASS | `marketplace.test.ts` rights required | — |
| S3.3 | Upload limits/quota/rate/quarantine | PASS | marketplace + security-matrix suites | — |
| S3.4 | Processing schema/quality/status | PASS | marketplace.test.ts pipeline | — |
| S3.5 | Seller dashboard own data only | PASS | security-matrix IDOR | — |
| S3.6 | Resubmit after request-changes | PASS | `sellerResubmitAfterChanges` + acceptance | — |
| S4.1 | Admin queue with metadata/quality/rights | PASS | dashboard + detail route | — |
| S4.2 | Approve/reject/request-changes audited | PASS | `request_changes`→`request_evidence` | — |
| S4.3 | No self-approve (seller/uploader) | PASS | `self_review_forbidden` + security-matrix | — |
| S4.4 | Publication gates + idempotent publish | PASS | marketplace.test.ts | — |
| S4.5 | Uncertain rights stay pending | PASS | rights-scanner + decision | — |
| S5.1 | Catalog published only | PASS | listPublishedDatasets + takedown test | — |
| S5.2 | Search/filters | PASS | `catalog.ts` + acceptance filter | — |
| S5.3 | Dataset page fields + preview rights | PASS | publicListingView | — |
| S5.4 | UI price == checkout price | PASS | acceptance listing/checkout 4200 | — |
| S5.5 | Empty/loading/not-found/withdrawn UI | PASS | MarketplaceDashboard states | — |
| S6.1 | Checkout order + server price | PASS | attemptPurchase server amount | — |
| S6.2 | Stripe test webhook signed/idempotent | PASS | webhook.test.ts | — |
| S6.3 | One entitlement / no dup webhook | PASS | webhook + fulfill idempotency | — |
| S6.4 | Signed short-lived download | PASS | download-grant + acceptance | — |
| S6.5 | Takedown revokes download | PASS | security-matrix | — |
| S6.6 | Purchases flag off in prod | PASS | commerce + readiness | — |
| S7.1 | Sales report gross/fee/net/status | PASS | sellerSalesReport fields | — |
| S7.2 | Ledger reconcile + refund | PASS | reconcileSellerLedger + acceptance | — |
| S7.3 | Payouts not available UI + docs | PASS | dashboard note + MARKETPLACE_OPS | — |
| S8.1 | Security matrix automated | PASS | security-matrix.test.ts | — |
| S8.2 | Storage recovery non-prod | PASS | recovery.test.ts | — |
| S8.3 | Health/retries/audit/cleanup dry-run | PASS | cleanup dryRun default + health | — |
| S8.4 | UI states for backend pages | PASS | MarketplaceDashboard | — |
| G9 | Full acceptance gate | PASS | see below | External prod actions only |

## Local evidence (2026-10-22)

```text
$ node --import tsx --test src/lib/noro-data/marketplace/*.test.ts
# tests 42
# pass 42
# fail 0

$ node --import tsx --test src/lib/noro-data/company-data/commercial-path.test.ts
# tests 4  # pass 4

$ npx eslint src/lib/noro-data/marketplace … --max-warnings 0
# exit 0

$ npm run build
# Compiled successfully; exit 0
```

Production uploads remain closed. Live payments remain disabled. No production DDL/deploy/restart performed in this loop.

## Remaining external / production actions (BLOCKED externally)

1. Stripe test webhook endpoint + secret configuration on Fly
2. Authorized `externalRef` DDL apply (migration prepared; prod column absent as of prior read-only probe)
3. Production deploy authorization
4. Payout provider + business KYC prerequisites
5. Authorized production IDOR / restart drills

## Final report

### Completed features (proving tests)

- Self-review forbidden — `security-matrix` + `acceptance`
- Resubmit after changes — `acceptance`
- Catalog filters + price equality — `acceptance`
- Signed download grants — `acceptance` + grant/redeem routes
- Seller ledger reconcile — `acceptance`
- Cleanup dry-run default — `recovery`
- Stripe webhook / recovery / matrix — existing suites (re-verified)

### Production checks this loop

None new (read-only prod probes already documented historically). No mutations.

### Confirmation

Production seller uploads and live payments remain **disabled**.
