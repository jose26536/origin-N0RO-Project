# NORO Marketplace — final end-to-end readiness audit

**Date:** 2026-10-21  
**Branch:** `cursor/registry-recovery-pipeline-1859` · PR #73  
**Production app:** `n0ro` (Fly) · page `/data/marketplace`  
**Constraint honored:** no real charges initiated, purchases not enabled, no deploy, no secret changes.

---

## Executive verdict

**Marketplace is NOT ready for a first paying customer.**

| Surface | Ready? |
|---|---|
| Seller Marketplace (`/api/noro-data/marketplace/*`) | **No** — purchases disabled, **0 published listings**, checkout is **ledger-only** (no Stripe card capture) |
| Company Data product catalog (`/api/v1/company-data/datasets`) | **Listing only** — purchase returns `purchase_disabled`; rights not confirmed |
| Verify / API / Intelligence / Leads Stripe launch trials | **Live Stripe checkout is ON** in production (`billing.live: true`) — separate from Marketplace dataset sales |

---

## Readiness table

| # | Feature | Result | Evidence | Remaining blocker |
|---|---|---|---|---|
| 1 | **Catalog** — browse datasets with counts, source, freshness, coverage, price, restrictions | **FAIL** (Marketplace) / **PASS** (Company Data listing) | Live `GET /api/noro-data/marketplace/catalog` → `returned:0`, `listings:[]`, `purchaseEnabled:false`. Live Company Data datasets returns **1** product with `activeRecords:13385`, coverage, pricing $299, limitations, legal notice, `asOf:2026-10-19`. Marketplace `publicListingView` *can* expose `rowCount`, licence, attribution, price when listings exist (code). | Publish ≥1 cleared Marketplace listing **or** treat Company Data as the only catalog; Marketplace UI catalog empty for buyers. |
| 2 | **Authentication** — sign-in; access only authorized datasets | **PASS** (gates) / **NOT VERIFIED** (interactive OAuth) | Live profile `GET /api/noro-data/marketplace/profile` → **401** without session. Purchase POST → **401** “Sign in required.” Code: `requireMarketplaceProfile` + `authorizeBuyerDatasetAccess` (owner or COMPLETED purchase). Unit tests cover ownership/download denial. Interactive Google login not completed in this audit. | Complete one signed-in smoke in browser when ready; no code blocker for session gate. |
| 3 | **Purchase** — working checkout + payment confirmation | **FAIL** | Marketplace commerce is **ledger entitlement**, not Stripe (`commerce.ts`: mode `"ledger"` \| `"disabled"`). Live catalog: `purchaseMode:"disabled"`. Enabling `NORO_MARKETPLACE_PURCHASES_ENABLED` would complete purchases **without charging a card**. Company Data `POST …/purchase` → **403** `purchase_disabled`, `liveCheckoutEnabled:false`, `redistributionRightsConfirmed:false`. **Contrast:** `GET /api/noro-data/billing/checkout` → Stripe **`mode:"live"`, `live:true`** for Verify/API/etc. launch products. | Do **not** flip Marketplace purchase flag until Stripe Checkout/Connect is wired. Confirm rights + `livePayments` for Company Data before any dataset card charge. |
| 4 | **Delivery** — download file or API credentials after payment | **PASS** (code/tests) / **FAIL** (production path) | Code: `downloadPurchasedDataset` reads processed storage key → CSV/JSON; `searchPurchasedRecords` for API. Memory + prisma tests: purchase → download → API search. Live: no published datasets → nothing to deliver; purchases disabled. API keys for Company Data are console-issued, not granted by Marketplace purchase. | Need published dataset with `processedStorageKey` + entitled buyer; or Company Data paid delivery after rights clearance. |
| 5 | **Entitlements** — block unpaid, unauthorized, duplicate events, expiry | **PASS** (unpaid/dup/owner) / **FAIL** (subscription expiry) | Unpaid → `purchase_required` (tested). Duplicate `attemptPurchase` returns existing COMPLETED (idempotent). Rights FAIL blocks publish (tested). **No subscription expiry / revocation** on Marketplace ledger intents (`COMPLETED` is permanent one-shot). Company Data monthly model not enforced via Stripe for datasets. | Add expiry/revoke if selling subscriptions; wire Stripe webhook → entitlement status. |
| 6 | **Data rights** — only cleared datasets purchasable | **PASS** (controls) | Publish blocked without legal approve / rights (`publish_blocked`, rights scanner). Contractor Intelligence: `redistributionRightsConfirmed:false` → purchase blocked. FL registry not in commercial allowlist. Live purchase commercial flags all false. | Human confirmation of NYC Open Data redistribution for paid product before enabling purchase. |
| 7 | **Production status** — live gates | **PASS** (Marketplace off) / **WARN** (platform Stripe live) | Marketplace: `purchaseEnabled:false`, `purchaseMode:disabled`, listings empty. Company Data: `livePayments:false`. Fly secrets present: `NORO_MARKETPLACE_PURCHASES_ENABLED`, `NORO_STRIPE_LIVE_CHECKOUT_ENABLED`, Stripe live keys. Health endpoint **hardcodes** `billing.live:false` while checkout reports `live:true` — misleading. | Decide whether platform live Stripe should stay on for Verify/API while Marketplace stays off (current). Fix health reporting if ops rely on it. |
| 8 | **Tests** | **PASS** (after fix) | `marketplace.test.ts` **14/14**. `readiness.test.ts` included earlier. `persistence.test.ts` **4/4** after corrupt-xlsx error mapping fix. `commercial-path.test.ts` **4/4**. Stripe **test-mode** end-to-end Marketplace checkout: **NOT VERIFIED** — no Stripe path exists for Marketplace. Did not place a real charge. | Implement Stripe test Checkout for Marketplace before claiming paid E2E. |

---

## Two products confused as one

| | **Data Marketplace** | **Company Data** |
|---|---|---|
| UI | `/data/marketplace` | API + datasets catalog |
| Catalog API | `/api/noro-data/marketplace/catalog` | `/api/v1/company-data/datasets` |
| Live listings | **0** | **1** (Contractor Intelligence) |
| Money path | Ledger only (when flag on) | Purchase stub 403; no Stripe session |
| Delivery | CSV/JSON download + records API after COMPLETED purchase | Bearer API key + registry/search (phones gated) |

---

## Production probes (2026-10-21)

```text
GET  /api/noro-data/marketplace/catalog
  → purchaseEnabled:false purchaseMode:disabled returned:0 listings:[]

POST /api/v1/company-data/datasets/noro_contractor_intelligence/purchase
  → 403 purchase_disabled redistributionRightsConfirmed:false livePaymentsGlobal:false

GET  /api/noro-data/billing/checkout
  → billing.mode:live billing.live:true  (Verify/API/Intelligence/Leads prices present)

GET  /api/v1/noro-data/health
  → billing.live hardcoded false (does not reflect checkout live flag)
```

---

## Safe local fix applied this audit

- Corrupt/truncated `.xlsx` uploads that pass ZIP magic now fail with `unsupported_format` instead of an uncoded ExcelJS throw (`service.ts`). Persistence test green again.

---

## Minimum work before first paying Marketplace / dataset customer

1. **Rights:** Explicitly confirm commercial redistribution for the dataset to sell (NYC LOB / seller attestation). Set `redistributionRightsConfirmed` (Company Data) or admin legal APPROVED + publish (Marketplace).  
2. **Real checkout:** Implement Stripe Checkout (test first) for dataset purchase — **do not** enable `NORO_MARKETPLACE_PURCHASES_ENABLED` while mode is ledger-only (that grants free entitlements).  
3. **Inventory:** Publish ≥1 Marketplace listing with processed file **or** enable Company Data paid access with delivery of phones only after paidAccess flags.  
4. **Entitlement lifecycle:** Webhook → COMPLETED; handle refunds/cancels; add expiry if subscription.  
5. **E2E test:** Stripe **test** mode: sign-in → checkout → webhook → download/API.  
6. **Ops:** Keep Marketplace flag off until 2–5 done. Treat platform `NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true` as intentional only for launch products — confirm that is desired.

---

## Approvals required (no action taken)

- Enable Marketplace purchases / Company Data `livePayments`  
- Confirm dataset redistribution rights  
- Any deploy or secret change  
- Real card charges for datasets (platform Verify/API live checkout already active — outside Marketplace scope)

**Bottom line:** Page + routes exist and unit/persistence tests largely pass, but production Marketplace has **nothing for sale**, **purchases off**, and **no Stripe payment path**. Not ready for a paying Marketplace customer.
