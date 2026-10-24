# NORO Design Regression Audit

**Audit date:** 2026-10-24 (Africa/Casablanca)  
**Auditor:** Cloud Agent (investigation only — no UI code restored)  
**Repository:** `ELkhomssi/noro`  
**HEAD audited:** `9de225f` on `cursor/marketplace-production-readiness-1859`  
**Production deploy line:** Same branch family as `cursor/data-marketplace-1859` (tip `a66ca50` for UI-only commits; production-readiness adds marketplace backend/Stripe commits through `9de225f`).

This document identifies where approved visual design diverged from what ships today, with git evidence. Restoration must **not** reset branches, revert backend/marketplace logic, or delete database/Stripe work (see §7).

---

## Executive summary

| Area | Last approved baseline (evidence) | What HEAD ships | Primary cause |
|------|-----------------------------------|-----------------|---------------|
| **Landing hero** | AI-native stack: `a0ea072` + globe fixes `aa4dc31`, `a66ca50`; visibility polish `b8d73cd` **not merged** | Globe-centric hero; globe paint fixes partially on HEAD | Missing merge of `b8d73cd`; optional tension with **premium orbit hero** on `main` (`ce846cc`) and `cursor/company-inventory-landing-1859` |
| **NORO logo** | `noro-logo.tsx` (`/nor3.png`) — last touched `1c0cae5`; premium pass `ce846cc` on `main` | **Still correct** in `nav-bar.tsx` and `WorkspaceShell.tsx` | No regression in nav logo; globe is separate in hero |
| **AgentGlobe** | Introduced on landing in `a0ea072`; component + CSS from PR #60 / `5a080e5` | Present in hero; last component edit `a66ca50` | Visibility regression addressed on branch `cursor/landing-globe-visibility-1859` (`b8d73cd`) but **not** on production-readiness HEAD |
| **Marketplace UI** | Institutional shell `83b0bae` on `cursor/marketplace-master-design-1859` (~120 `nx-mkt` class uses + ~190 CSS rules) | Generic `NdButton` / `NdInput` workspace (`4695a2f` lineage); **zero** `nx-mkt` in `src/` on HEAD | **`83b0bae` never merged** into deploy branch; continued work on `4695a2f` dashboard + `6b1e67e` Stripe UI delta only |
| **Other products** | Premium shell `ce846cc` on **`main`** (unreachable); on deploy line `fc4b232` / `558eaf3` for AI-native product shell | Minor drift from `558eaf3` (WorkspaceShell −5/+1 vs `ce846cc` path unreachable) | Parallel lineage since `7188372` merge-base with `main` — not a single recent “revert” commit |

**Likely what the 2026-10-24 screen recording shows:** dim or weak **AgentGlobe** (fix exists but unmerged) and a **non-institutional Marketplace** (approved master design exists on `83b0bae` but was bypassed when production-readiness continued from `a66ca50`).

---

## 1. Repository topology (why “main” is not the deploy baseline)

```text
main (Sept 2025 premium reset: ce846cc, e6466b0, c8e99e7)
  │
  └── merge-base with HEAD: 7188372  (~58 commits on marketing/globe/marketplace path not on main)

HEAD line (Oct 2025): … → a0ea072 (AgentGlobe landing) → … → 4695a2f (marketplace polish)
                    → a66ca50 (globe paint) ─┬→ 83b0bae (master marketplace UI)  [NOT merged to prod-readiness]
                                               └→ 6b1e67e … → 9de225f (Stripe / readiness)
```

Commands:

```bash
git merge-base HEAD main
# 718837291f550cb28bb6a8fac541cd9a976039ad

git merge-base --is-ancestor ce846cc HEAD && echo yes || echo no
# ce846cc NOT ancestor

git merge-base --is-ancestor 83b0bae HEAD && echo yes || echo no
# 83b0bae NOT ancestor

git merge-base --is-ancestor b8d73cd HEAD && echo yes || echo no
# b8d73cd NOT ancestor
```

**Implication:** “Last approved” must be stated **per lineage**. Production UI follows the **data-marketplace / production-readiness** line, not `origin/main`.

---

## 2. Landing page

### 2.1 Last approved baselines (two documented lineages)

| Baseline | Commit | Date (UTC) | Subject | Key files |
|----------|--------|------------|---------|-----------|
| **Premium marketing (main)** | `e6466b0` | 2026-09-29 | Apply NORO premium design reset | Broad marketing + product surfaces |
| **Premium hero composition (main)** | `ce846cc` | 2026-09-29 | Polish dashboard shell: NORO logo everywhere | `hero-section.tsx` uses `HeroOrbit`, `HeroPlatform`, `HeroFloatCards` |
| **AI-native landing + AgentGlobe (deploy line)** | `a0ea072` | 2026-10-21 | Restore landing AgentGlobe and Marketplace nav link | `hero-section.tsx`, new `AgentGlobe.tsx`, `globals.css` |
| **Ask bar + professions** | `1d8076c` | (deploy line) | Restore AI Native landing ask bar | `AiNativeAskBar.tsx`, hero wiring |
| **Globe visibility / OAuth return** | `aa4dc31` | 2026-10-21 | Fix landing globe visibility and marketplace Google return | hero + routing |
| **Globe paint / viewport** | `a66ca50` | 2026-10-21 | Fix landing globe paint: size fallback, no IO pause | `AgentGlobe.tsx`, `globals.css`, `hero-section.tsx` |
| **Globe brightness (unmerged)** | `b8d73cd` | 2026-10-21 | Brighten landing AgentGlobe | `AgentGlobe.tsx`, `globals.css` on `origin/cursor/landing-globe-visibility-1859` |

**Test-enforced contract on deploy line:** `src/app/(marketing)/_components/hero-section.test.ts` requires `AiNativeAskBar`, `AgentGlobe`, `data-agent-globe`, and `onGlobePhase` — so a blind revert to orbit-only `ce846cc` hero **breaks** current approved tests unless the test contract is explicitly revised.

### 2.2 Regression commit (hero composition change)

| Commit | Files (stat) | What changed |
|--------|--------------|--------------|
| **`a0ea072`** | `hero-section.tsx` (~86 lines churn), **`AgentGlobe.tsx` (+321)**, `globals.css` (+56), `AiNativeAskBar.tsx`, `product-nav.ts`, `hero-section.test.ts` | Removed `HeroOrbit` / `HeroPlatform` / `HeroFloatCards` from hero; centered layout around **AgentGlobe** + ask bar phase wiring |

Evidence (premium hero at `ce846cc`):

```bash
git show ce846cc:src/app/\(marketing\)/_components/hero-section.tsx | head -15
# imports HeroPlatform, HeroOrbit, HeroFloatCards — no AgentGlobe
```

Evidence (HEAD):

```bash
git show HEAD:src/app/\(marketing\)/_components/hero-section.tsx | head -12
# imports AgentGlobe, AiNativeAskBar — no HeroOrbit
```

Orbit components **still exist** in tree (`src/app/(marketing)/_components/hero-orbit.tsx`) but are **unused** on HEAD hero.

### 2.3 Parallel branch: company inventory landing

`cursor/company-inventory-landing-1859` @ `1e26fc5` **reintroduces** `HeroOrbit` / `HeroPlatform` / `HeroFloatCards` and **removes** `AgentGlobe` from `hero-section.tsx` (diff vs HEAD). That branch optimizes copy/metrics, not the production-readiness HEAD.

**Conflict with user requirements:** User asked to **preserve AgentGlobe** while restoring professional landing. A straight cherry-pick from `company-inventory-landing-1859` hero **drops** AgentGlobe — not acceptable without a composed layout.

### 2.4 Landing regression not on HEAD

```bash
git log --oneline HEAD..origin/cursor/landing-globe-visibility-1859
# b8d73cd Brighten landing AgentGlobe so the sphere reads clearly in the hero.
```

Only commit missing from HEAD for globe visibility polish.

---

## 3. Brand identity — NORO logo vs AgentGlobe

### 3.1 Last approved logo implementation

| Item | Location | Evidence |
|------|----------|----------|
| **Mark + wordmark** | `src/app/(marketing)/_components/noro-logo.tsx` | `NoroLogoMark` / `NoroWordmark` use **`/nor3.png`**, clipped layout box (`4085edf`, premium `b64a147`, consolidated `1c0cae5`) |
| **Marketing nav** | `src/app/(marketing)/_components/nav-bar.tsx` | `<NoroWordmark size={30} … />` — **no** AgentGlobe in nav |
| **Product shell** | `src/components/noro-data/WorkspaceShell.tsx` | Imports `NoroLogoMark`, `NoroWordmark` from `noro-logo.tsx` |

**Finding:** The recording issue “logo replaced by globe” is a **hero composition** effect (large globe beside copy), **not** nav code replacing `NoroWordmark` with globe geometry. HUD/chrome on the globe component should be audited visually separately from nav logo.

### 3.2 AgentGlobe — original / current implementation

| Commit | Role |
|--------|------|
| **`a0ea072`** | Landing integration + new `src/components/noro-data/AgentGlobe.tsx` |
| **PR #60 / `5a080e5`** (referenced in CSS) | Source of ask-bar + globe styling blocks in `globals.css` |
| **`a66ca50`** | Paint/size/viewport fixes (on HEAD) |
| **`b8d73cd`** | Brightness/contrast fixes (**not** on HEAD) |

CSS anchor on HEAD:

```text
src/app/globals.css — comments at ~1169, ~1416 (AI Native ask bar + AgentGlobe)
```

---

## 4. Marketplace

### 4.1 Last approved marketplace design

| Commit | Branch | Date (UTC) | Subject |
|--------|--------|------------|---------|
| **`83b0bae`** | `cursor/marketplace-master-design-1859` | 2026-10-21 | Rebuild marketplace workspace as a master institutional product UI |

**Evidence of institutional UI:**

```bash
git show 83b0bae:src/components/noro-data/MarketplaceDashboard.tsx | rg -c 'className="nx-mkt'
# 120

git show 83b0bae:src/app/globals.css | rg -c 'nx-mkt'
# 190
```

Also in `83b0bae`:

- `src/components/noro-data/AuthGate.tsx` — marketplace auth shell additions (+114 lines in commit)
- `src/app/data/marketplace/page.tsx` — Suspense fallback wrapped in `<div className="nx-mkt">`

Parent chain: `83b0bae` → `a66ca50` → `4695a2f` on master-design branch only.

### 4.2 What HEAD ships

```bash
rg 'nx-mkt' src/
# No matches in entire src/ on HEAD

rg 'NdButton' src/components/noro-data/MarketplaceDashboard.tsx | wc -l
# NdButton-based UI (generic design system), not nx-mkt institutional shell
```

**Page wrapper regression** (`src/app/data/marketplace/page.tsx`):

| Version | Loading fallback |
|---------|------------------|
| **`83b0bae`** | `<div className="nx-mkt"><div className="nx-mkt__loading">…` |
| **HEAD (`9de225f`)** | Plain `<p className="px-6 py-16 text-[13px] text-[#9b98a8]">…` |

Metadata description also shifted from “Institutional data marketplace…” to “Live payments disabled…” (copy/legal, not necessarily regression).

### 4.3 Regression / bypass commits

| Commit | Date (UTC) | Subject | Impact |
|--------|------------|---------|--------|
| **`4695a2f`** | 2026-10-21 | Polish marketplace workspace: English-only guided seller UX | **~1075 lines** churn in `MarketplaceDashboard.tsx`; solidified **NdButton/NdInput** guided seller UX (tabs `sell`/`buy`/…) |
| **`83b0bae`** | 2026-10-21 | Master institutional product UI | **Correct** marketplace visual baseline — **never merged** into `cursor/marketplace-production-readiness-1859` |
| **`6b1e67e`** | 2026-10-23 | Stripe test Checkout, Connect prep | **+16/−1** lines in `MarketplaceDashboard.tsx` only (checkout redirect) — **preserve** during UI restore |

Diff magnitude vs approved UI:

```bash
git diff 83b0bae HEAD --stat -- src/components/noro-data/MarketplaceDashboard.tsx src/app/data/marketplace/page.tsx
# 2 files changed, 715 insertions(+), 728 deletions(-)
```

**Note:** `4695a2f` is **ancestor of HEAD**; institutional `83b0bae` is a **sibling** one commit ahead of `a66ca50`. Production work continued from `a66ca50` without merging `83b0bae`.

### 4.4 Other marketplace UI branches

- `cursor/marketplace-discovery-ui-1859` @ `a83117d` — large dashboard diff vs HEAD (~724/714 lines); not merged to production-readiness HEAD.
- Backend/marketplace commits (`17c672d`, `21824e6`, `bcb5db4`, Stripe infra, etc.) must remain untouched during visual restore.

---

## 5. Other product surfaces

Deploy line does **not** contain `ce846cc`. Use **reachable** commits on the same lineage:

| Product / surface | Route / shell | Last meaningful design commit on deploy line | Notes vs HEAD (`9de225f`) |
|-------------------|---------------|-----------------------------------------------|---------------------------|
| **Workspace shell** (shared) | `WorkspaceShell.tsx` | `558eaf3` (logo/nav); `ce846cc` only on `main` | `git diff ce846cc HEAD -- WorkspaceShell` — 1 line net (ce846cc unreachable); vs `558eaf3` minimal |
| **Product workspace** | `ProductWorkspace.tsx` | `fc4b232` (AI-native OS elevation) | Small diff vs `558eaf3` (+11/−6) |
| **Verify** | `/verify` → `src/app/verify/page.tsx` | `558eaf3` | No large recent UI revert commit found |
| **Intelligence** | `/data/intelligence` | `1c0cae5` | Consolidation commit |
| **Ask AI** | shell + `AskAiAssistant` / triggers | `fc4b232`, `1d8076c` (landing ask) | Landing wired in hero |
| **Company Data** | `/data/companies` | `a3909af` (rebuild around API/Leads/Intelligence) | Older structural commit; no Oct hero-style regression |
| **API / Leads / Docs** | under `/data/*` | `a3909af`, `6a9ff81`, `c3c17e9` | Follow data OS rebuild |
| **Marketplace** | see §4 | **`83b0bae`** (approved, unmerged) | **Largest regression** |

**Premium reset on `main` (`e6466b0`):** still the best reference for “Sept 2025 premium” typography/spacing tokens on marketing pages, but integrating it requires a **merge strategy**, not a full tree reset.

---

## 6. Shared design system / global CSS

| Change | Commit | Files | Notes |
|--------|--------|-------|-------|
| AgentGlobe + landing grid CSS | `a0ea072`, `a66ca50` | `globals.css` | Present on HEAD |
| Marketplace **`nx-mkt` token block** | **`83b0bae`** only | `globals.css` (~190 selectors) | **Absent on HEAD** — institutional marketplace cannot render correctly without restoring this block |
| AI Native ask bar tokens | PR #60 / `5a080e5` (comment in CSS) | `globals.css` | Present on HEAD |

**Finding:** Backend agents added marketplace **logic** on HEAD while the **institutional CSS + dashboard markup** from `83b0bae` never landed. This matches “Grok/Cursor backend tasks changed functionality but not restored approved UI.”

---

## 7. Safe, minimal restoration plan (awaiting approval)

**Do not execute until you approve this audit.** No deploy until visual restore is reviewed.

### Phase A — Marketplace (highest impact, clearest baseline)

1. **Restore from `83b0bae`** (file-level, not branch reset):
   - `src/components/noro-data/MarketplaceDashboard.tsx`
   - `src/app/data/marketplace/page.tsx`
   - `src/app/globals.css` — **only** the `nx-mkt` section (use `git show 83b0bae:src/app/globals.css` and patch hunks, or import block between identifiable comments; avoid clobbering AgentGlobe/ask-bar rules)
   - `src/components/noro-data/AuthGate.tsx` — only if diff vs HEAD is UI/shell-related (verify no auth logic regression)
2. **Re-apply** on top (manual merge, do not drop):
   - **`6b1e67e`** — Stripe test checkout redirect in purchase flow
   - Any later **non-UI** fixes in marketplace dashboard if they exist (grep `stripe`, `checkout`, `connect` vs `83b0bae`)
3. Run `npm run test:marketplace` and existing Playwright marketplace screenshots.

### Phase B — Landing / AgentGlobe

1. **Cherry-pick or file-restore `b8d73cd`** onto production-readiness (`AgentGlobe.tsx` + relevant `globals.css` hunks).
2. **Do not** replace nav logo; keep `NoroWordmark` as-is.
3. **Hero strategy (requires your product call):**
   - **Option B1 (deploy-line contract):** Keep `a0ea072` + `a66ca50` + `b8d73cd` globe-centric hero (matches `hero-section.test.ts`).
   - **Option B2 (premium composition):** Merge visual structure from `ce846cc` / `company-inventory-landing-1859` orbit/platform **while retaining** AgentGlobe in its intended slot (custom composition — **not** a single existing commit).
4. Update tests only if B2 changes the enforced contract.

### Phase C — Other products

1. Compare each product page to `558eaf3` / `fc4b232` snapshots; only restore files with proven visual drift (initial audit shows **no** single large Oct regression commit like marketplace).
2. Optional: port **token-level** polish from `e6466b0`/`ce846cc` on `main` via targeted CSS/component imports after marketplace + landing stable.

### Phase D — Verification

1. Visual checklist: landing, `/data/marketplace`, Verify, Intelligence, Leads, Company Data, billing/account.
2. Re-run marketing hero unit test + marketplace E2E/UI tests.
3. **No Fly deploy** until you sign off.

---

## 8. Design lock for all future agents (Grok, Cursor, others)

These rules are mandatory for any automated or human agent touching NORO UI:

1. **No redesign** without explicit written authorization from the product owner.
2. **No replacement** of approved components with generic templates or default shadcn-style forms when an approved institutional component exists.
3. **Never substitute** the NORO wordmark/mark (`noro-logo.tsx`, `/nor3.png`) with the AgentGlobe or decorative 3D assets in navigation or brand positions.
4. **AgentGlobe** remains a separate component with its own behavior; changes require visual comparison to baseline `a0ea072` + `b8d73cd`.
5. **No changes** to shared design tokens, `globals.css` theme blocks, or Tailwind config without explicit authorization.
6. **Do not revert** professional product pages to older layouts as a side effect of backend tasks.
7. **Backend / marketplace logic PRs** must not modify frontend design files unless the PR is explicitly labeled UI; if touched, diff against **`83b0bae`** (marketplace) and **`a66ca50`/`b8d73cd`** (landing).
8. **Every UI change** must be compared to the approved baseline commits listed in this audit before merge.
9. **Approved NORO design is source of truth**, not the latest model-generated UI.
10. **No production deploy** of visual changes until reviewed and explicitly approved.

---

## 9. Evidence commands (reproducible)

```bash
# Branch / ancestry
git rev-parse HEAD
git merge-base HEAD main
git merge-base --is-ancestor 83b0bae HEAD

# Landing
git log --oneline -5 -- src/app/\(marketing\)/_components/hero-section.tsx
git diff ce846cc HEAD --stat -- src/app/\(marketing\)/_components/hero-section.tsx

# Marketplace
git log --oneline -5 -- src/components/noro-data/MarketplaceDashboard.tsx
git diff 83b0bae HEAD --stat -- src/components/noro-data/MarketplaceDashboard.tsx

# Missing globe fix
git log --oneline HEAD..origin/cursor/landing-globe-visibility-1859

# nx-mkt presence
git show 83b0bae:src/app/globals.css | rg -c 'nx-mkt'
rg 'nx-mkt' src/ || true
```

---

## 10. Status

| Action | Status |
|--------|--------|
| Git / file investigation | **Complete** |
| `DESIGN_REGRESSION_AUDIT.md` | **Complete** |
| UI restoration | **Blocked — awaiting your approval** |
| Production deploy | **Do not deploy** until restore approved |

Please confirm: (1) marketplace baseline **`83b0bae`**, (2) landing **B1 vs B2**, and (3) whether to merge **`b8d73cd`** first. After approval, implementation should occur on a dedicated `cursor/design-restore-*-1859` branch with PR for review.
