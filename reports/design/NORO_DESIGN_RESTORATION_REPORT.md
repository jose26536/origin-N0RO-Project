# NORO Design Restoration Report

**Branch:** `cursor/design-restore-marketplace-ux`  
**PR:** [#75](https://github.com/ELkhomssi/noro/pull/75)  
**Updated:** 2026-10-24 (Africa/Casablanca)  
**Deploy / merge:** Not performed

## Summary

This branch restores NORO Master Design (`83b0bae` marketplace, premium landing B2) and adds a **second quality pass** for AI Ask, seller/buyer workspaces, and marketplace authentication — without changing APIs, schema, Stripe, or business rules.

---

## Quality correction (PR #75 follow-up)

### 1. Landing — AI Ask experience

| Before | After |
|--------|--------|
| Flat input + small profession chips + underline example links | **Framed command surface** (`noro-ask-bar__frame`) with kicker, live status line, premium input + gradient CTA |
| Seven cramped role buttons | **Connected workflow rail** (ICP → Track) with step index, active/past states, horizontal scroll on tablet/mobile |
| Weak hierarchy | **Prompt chips** (rounded), improved typography and spacing; hero uses full-width ask on desktop |

**Files:** `src/components/noro-data/AiNativeAskBar.tsx`, `src/app/globals.css` (ask-bar block), `src/app/(marketing)/_components/hero-section.tsx`

**Screenshot:** `reports/design/screenshots/02-landing-ai-ask-section.png`, `01-landing-full.png`

### 2. Seller dashboard — master design

| Screen | Improvements |
|--------|----------------|
| **Overview** | Metric tiles (inventory / published / in pipeline) from real API counts — no fabricated datasets |
| **Create dataset (step 1)** | `SellerStepHeader` + progress bar; institutional canvas |
| **Upload (step 2)** | Enhanced drop zone (gradient, dashed border, clearer copy) |
| **Pipeline / quality / list (3–5)** | Step headers, explicit “not legal verification” copy; rights section unchanged logically |

**Files:** `src/components/noro-data/MarketplaceDashboard.tsx`, `src/app/globals.css` (`nx-mkt__metrics`, `nx-mkt__step-head`, `nx-mkt__pipeline`, drop zone)

**Screenshots:** `04-seller-overview.png` … `09-seller-list-rights-step5.png`

### 3. Buyer dashboard

| Pane | Improvements |
|------|----------------|
| **Overview** | Sub-nav + metric tiles (catalogue count, role, purchases placeholder) |
| **Discover** | Existing catalogue cards; honest empty state |
| **Purchased** | Empty state — no invented purchase history |

**Screenshots:** `12-buyer-overview.png`, `03-marketplace-catalogue-empty.png`, `13-buyer-purchased-empty.png`

### 4. Sign-up / account — master design

| Flow | Improvements |
|------|----------------|
| **Marketplace sign-up / sign-in** | `nx-mkt__auth-shell` card, tab control, Google entry, password show/hide |
| **Buyer/seller onboarding** | Role **cards** (not bare `<select>`) + profile fields |

**Screenshots:** `10-marketplace-signup.png`, `11-marketplace-signin.png`, `14-buyer-seller-onboarding.png`

### 5. Shell

- `/data/marketplace` remains full-bleed (no duplicate command-center top bar).

---

## Baselines preserved

| Area | Commit / reference |
|------|-------------------|
| Marketplace institutional UI | `83b0bae` |
| Stripe checkout redirect | `6b1e67e` |
| Landing B2 | HeroOrbit/Platform + NORO mark + AgentGlobe panel |
| AgentGlobe brightness | `b8d73cd` |

---

## Files changed (cumulative on branch)

- `src/components/noro-data/AiNativeAskBar.tsx`
- `src/app/globals.css`
- `src/app/(marketing)/_components/hero-section.tsx`
- `src/components/noro-data/MarketplaceDashboard.tsx`
- `src/components/noro-data/AuthGate.tsx`
- `src/components/noro-data/WorkspaceShell.tsx`
- `src/app/data/marketplace/page.tsx`
- `src/components/noro-data/AgentGlobe.tsx`
- `tests/design/master-visual-capture.spec.ts`
- `playwright.design.config.ts`
- `reports/design/NORO_DESIGN_RESTORATION_REPORT.md`
- `reports/design/screenshots/*`

---

## Visual validation (mandatory captures)

Captured via `npx playwright test -c playwright.design.config.ts` against local dev (`3010`).

| # | Requirement | Screenshot |
|---|-------------|------------|
| 1 | Full landing | `01-landing-full.png` |
| 2 | AI Ask section | `02-landing-ai-ask-section.png` |
| 3 | Marketplace catalogue | `03-marketplace-catalogue-empty.png` |
| 4 | Seller overview | `04-seller-overview.png` |
| 5 | Seller create dataset | `05-seller-create-dataset-step1.png` |
| 6 | Seller upload | `06-seller-upload-step2.png` |
| 7 | Seller processing/review | `07-seller-pipeline-step3.png`, `08-seller-quality-step4.png` |
| 8 | Buyer overview | `12-buyer-overview.png` |
| 9 | Buyer purchased | `13-buyer-purchased-empty.png` |
| 10 | Sign up | `10-marketplace-signup.png` |
| 11 | Sign in | `11-marketplace-signin.png` |
| 12 | Buyer/seller onboarding | `14-buyer-seller-onboarding.png` |

**Authenticated session method:** Playwright mocks `GET/POST /api/noro-data/console` (real auth architecture unchanged) and marketplace profile/catalog/seller APIs with **empty** data unless noted — no synthetic listings, purchases, or earnings.

---

## Tests & build

| Check | Result |
|-------|--------|
| `npm run test:marketplace` | 80/80 pass |
| Hero unit tests | 3/3 pass |
| `playwright.design.config.ts` | 4/4 pass |
| `npm run build` | Pass |

---

## Remaining / known limits

1. **Purchased datasets UI** — Empty until real checkout entitlements exist (by design).
2. **Seller pipeline screenshots** — Steps 3–4 show empty pipeline until a real import runs (no fake rows added).
3. **Production deploy** — Awaiting explicit approval.

---

## Design lock

See `reports/design/DESIGN_REGRESSION_AUDIT.md` §8. Master design (`nx-mkt` + premium landing) is the acceptance baseline for future agents.
