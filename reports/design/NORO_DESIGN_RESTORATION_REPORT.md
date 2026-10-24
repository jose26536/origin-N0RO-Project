# NORO Design Restoration Report

**Branch:** `cursor/design-restore-marketplace-ux`  
**Base:** `cursor/marketplace-production-readiness-1859`  
**Date:** 2026-10-24 (Africa/Casablanca)  
**Deploy:** Not performed (per instructions)

## Summary

Restored approved premium landing composition (**B2**: HeroOrbit / HeroPlatform + NORO mark + complementary AgentGlobe panel) and institutional Marketplace UI from commit **`83b0bae`**, while preserving Stripe test Checkout redirect from **`6b1e67e`** and all marketplace backend behavior. Added marketplace full-bleed shell mode so the institutional workspace is not double-wrapped by the generic command-center top bar.

## Baselines applied

| Area | Source commit / branch | Notes |
|------|------------------------|--------|
| Marketplace UI | `83b0bae` | `MarketplaceDashboard.tsx`, `page.tsx`, `AuthGate` marketplace gate, `nx-mkt` CSS block |
| Stripe checkout UI | `6b1e67e` (re-applied) | `tryPurchase()` redirect to `checkoutUrl` |
| AgentGlobe polish | `b8d73cd` | Brighter sphere + landing globe CSS |
| Landing B2 | `ce846cc` / company-inventory hero + `a0ea072` globe wiring | Two-column premium hero; compact evidence graph |

## Files changed

| File | Change |
|------|--------|
| `src/app/(marketing)/_components/hero-section.tsx` | Premium orbit/platform + logo; ask bar drives compact AgentGlobe |
| `src/app/globals.css` | Brightened `.nx-landing-globe`; compact variant; full **`nx-mkt`** design system (~747 lines) |
| `src/components/noro-data/AgentGlobe.tsx` | Restored brightness/contrast from `b8d73cd` |
| `src/components/noro-data/MarketplaceDashboard.tsx` | Restored from `83b0bae` + Stripe checkout redirect |
| `src/app/data/marketplace/page.tsx` | Restored institutional metadata + `nx-mkt` loading shell |
| `src/components/noro-data/AuthGate.tsx` | Restored marketplace institutional sign-up; logo mark; password show/hide; buyer/seller guidance copy |
| `src/components/noro-data/WorkspaceShell.tsx` | Marketplace route: hide duplicate top bar; full-bleed main for `nx-mkt` |
| `reports/design/NORO_DESIGN_RESTORATION_REPORT.md` | This report |
| `reports/design/screenshots/*` | Visual validation captures |

## Components restored

- **Marketing:** `HeroOrbit`, `HeroPlatform`, `HeroFloatCards`, NORO `/nor3.png` mark in hero stage, `AiNativeAskBar` with phase wiring to `AgentGlobe`
- **Marketplace:** `nx-mkt__*` institutional shell (rail nav, seller steps 1–5, buy catalog, admin queue, account profile with buyer/seller role)
- **Auth:** Marketplace-specific `nx-mkt` registration gate with Google OAuth link (unchanged backend)

## Seller & buyer UX (83b0bae + preserved logic)

- **Seller:** Rail → Account → Sell with stepped flow (Describe → Import → Pipeline → Quality → List); attestation and human review messaging retained in copy
- **Buyer:** Buy tab catalog, purchase, download; empty states when no listings / no purchases (no fabricated data)
- **Account:** Post-auth profile with **seller / buyer** role selection (not forced at email sign-up)

## Sign-up / sign-in

- Marketplace: institutional gate with Google + email/password, 8+ char password, show/hide toggle, short copy explaining buyer/seller choice after registration
- Other products: existing `AuthGate` with password visibility toggle added (no auth weakening)

## Tests & build

| Check | Result |
|-------|--------|
| `npm run test:marketplace` | **80/80 pass** |
| `node --import tsx --test src/app/(marketing)/_components/hero-section.test.ts` | **3/3 pass** |
| `npm run build` | **Success** |
| `npm run lint` | Pre-existing repo-wide issues unchanged (not introduced by this branch) |

## Screenshots (validation)

Captured at `http://127.0.0.1:3010` (local dev). Paths:

| Page | File |
|------|------|
| Landing (desktop) | `reports/design/screenshots/landing-desktop.png` |
| Landing (mobile) | `reports/design/screenshots/landing-mobile.png` |
| Marketplace sign-up (desktop) | `reports/design/screenshots/data-marketplace-auth-desktop.png` |
| Marketplace (mobile) | `reports/design/screenshots/data-marketplace-mobile.png` |
| Verify | `reports/design/screenshots/verify-desktop.png` |
| Intelligence | `reports/design/screenshots/data-intelligence-desktop.png` |
| Company Data | `reports/design/screenshots/data-companies-desktop.png` |
| Leads (Ask/discover surface) | `reports/design/screenshots/data-leads-desktop.png` |

### Landing comparison

- **Before (HEAD):** Globe-dominated centered hero; orbit/platform unused
- **After:** Premium left-aligned copy + orbit/platform/NORO mark; AgentGlobe in secondary **Evidence graph** panel (does not replace logo)

### Marketplace comparison

- **Before (HEAD):** Generic `NdButton` workspace inside command-center chrome
- **After:** `nx-mkt` institutional layout; dedicated auth gate; sidebar product nav retained; command-center top bar suppressed on `/data/marketplace`

## Remaining issues / follow-ups

1. **Authenticated seller/buyer dashboards** — Screenshots above are unauthenticated or session-gated; staging login needed for full seller pipeline / purchase history captures (no synthetic sellers or fake transactions added).
2. **ESLint** — Repository has extensive pre-existing lint debt; no new lint gate on this branch.
3. **Deploy** — Awaiting explicit approval before Fly.io or merge to production branches.

## Design lock

See `reports/design/DESIGN_REGRESSION_AUDIT.md` §8 for agent rules; this restoration is the new UI baseline for landing B2 and marketplace `83b0bae` + Stripe redirect.
