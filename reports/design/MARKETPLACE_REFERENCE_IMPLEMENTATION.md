# Marketplace Approved Reference — Implementation Report

**Branch:** `cursor/marketplace-approved-reference-1859`  
**Date:** 2026-10-24 (Africa/Casablanca)  
**Scope:** Marketplace routes only (no landing / Verify / Intelligence changes)

## Summary

Implemented the **light enterprise SaaS** marketplace experience from the approved reference image using a scoped design system (`.mp-ref` / `marketplace-reference.css`) and a new `MarketplaceReferenceApp` wired to **existing** NORO marketplace APIs, Supabase session (`useNoroSession`), and Stripe checkout redirect behavior.

## Design comparison

| Reference element | Implementation | Notes |
|-------------------|----------------|-------|
| Navy sidebar + light workspace | `mp-ref__sidebar` + `mp-ref__main` | Marketplace-only layout |
| Top search + account | `mp-ref__topbar` | Search calls `/catalog?q=` |
| Trust row | Static copy tied to real `purchaseEnabled` flag | No fake user counts |
| Category filters | UI chips → `category` query param | Empty catalogue → professional empty state |
| Dataset cards | Grid from `catalog` API | **No** star ratings or fake reviews |
| Become a seller | Routes to upload flow | |
| Split auth screen | `mp-ref__auth-split` | 3-step buyer/seller onboarding |
| Seller KPIs | `/seller/datasets` + `/seller/sales` | Zeros for new sellers |
| Upload wizard | 3 steps (details → file → review) | Draft must exist before upload (API order) |
| Purchase | Detail view + existing `POST …/purchase` | Stripe test redirect preserved |

## Modified / added files

| File | Purpose |
|------|---------|
| `src/styles/marketplace-reference.css` | Scoped reference design tokens |
| `src/app/data/marketplace/layout.css` import via `layout.tsx` | Load styles only under marketplace |
| `src/app/data/marketplace/page.tsx` | Renders `MarketplaceReferenceApp` |
| `src/components/noro-data/marketplace/MarketplaceReferenceApp.tsx` | Main UI + API wiring |
| `src/components/noro-data/marketplace/format.ts` | Price/display helpers |
| `src/components/noro-data/WorkspaceShell.tsx` | Full bypass for `/data/marketplace` (marketplace owns chrome) |
| `tests/design/master-visual-capture.spec.ts` | Selector updates for new auth strings |

**Preserved (not deleted):** `MarketplaceDashboard.tsx` (legacy `nx-mkt` UI) for rollback / admin parity if needed.

## Backend integration

| Feature | API | Status |
|---------|-----|--------|
| Catalogue | `GET /api/noro-data/marketplace/catalog` | Connected |
| Profile | `PUT /api/noro-data/marketplace/profile` | Connected |
| Seller datasets | `GET/POST …/seller/datasets` | Connected |
| Import upload | `POST …/datasets/:id/import` | Connected |
| Sales / earnings | `GET …/seller/sales` | Connected (ledger; payouts note shown) |
| Purchase | `POST …/datasets/:id/purchase` | Connected (+ checkout URL redirect) |
| Dataset detail | `GET …/datasets/:id` | Connected |
| Admin queue | `GET …/admin/queue` | Read-only list in admin view |

**Not exposed in new UI (APIs unchanged, report-only):**

- Full legacy seller pipeline UI (owner-quality, product save, rights POST, admin review actions) — still on server; new upload review shows pipeline JSON. **Follow-up:** add guided buttons calling existing endpoints without redesigning backend.
- Buyer purchase history — **no list API found**; Purchased empty state is honest.

## Account creation tests

| Step | Behavior |
|------|----------|
| 1 | Buyer / Seller selection (local state → profile role) |
| 2 | Sign up / Sign in via existing `post({ action })` + Google link |
| 3 | Marketplace profile PUT (display name, organization) |

Validation: password length, confirm password, terms checkbox on sign-up.

## Tests & build

| Check | Result |
|-------|--------|
| `npm run test:marketplace` | 80/80 pass |
| `npm run build` | Pass |
| `npx playwright test -c playwright.design.config.ts` | 5/5 pass (2026-10-24) |

## Screenshots (reference UI captures)

| File | Page |
|------|------|
| `ref-marketplace-auth.png` | Auth split (manual / design reference) |
| `10-marketplace-signup.png` | Account type + sign-up |
| `11-marketplace-signin.png` | Sign-in step |
| `14-buyer-seller-onboarding.png` | Profile completion (null profile) |
| `03-marketplace-catalogue-empty.png` | Buyer browse (empty catalogue) |
| `12-buyer-overview.png` | Buyer workspace |
| `04-seller-overview.png` | Seller dashboard (zero metrics) |
| `05-seller-create-dataset-step1.png` | Upload wizard step 1 (details) |
| `06-seller-upload-step2.png` | Upload wizard step 2 (file) |
| `15-marketplace-dataset-purchase.png` | Dataset detail + purchase (fixture listing in test only) |

Regenerate:

```bash
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3010 npx playwright test -c playwright.design.config.ts
```

## Walkthrough videos

| File | Contents |
|------|----------|
| `reports/design/demos/demo_landing_page.mp4` | Landing `/` hero + scroll |
| `reports/design/demos/demo_marketplace_dashboard.mp4` | Marketplace browse + seller dashboard (mock session for capture) |
| `reports/design/demos/marketplace_demo_01_auth.mp4` | Marketplace auth split → sign-in |

## Remaining issues

1. **Upload wizard step order vs reference mockup:** Reference shows “Upload” first; NORO API requires a **dataset draft** before import — implemented as **Details → Upload → Review**.
2. **Extended seller pipeline** (quality accept, rights attestation form, product listing save, admin publish) — not yet re-skinned in reference UI; backend unchanged.
3. **Buyer purchase library** — needs a read API if historical purchases should list in UI.
4. **Mobile sidebar** — hidden on small screens; add drawer in follow-up.
5. **Deploy / merge** — awaiting explicit approval.

## Shared component change (explained)

`WorkspaceShell` returns children only for `/data/marketplace` so the reference layout is not double-wrapped by the dark NORO product shell. **No** global CSS or landing components were modified.
