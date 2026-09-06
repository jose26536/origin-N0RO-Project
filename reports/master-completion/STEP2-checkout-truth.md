# STEP 2 — Checkout truth / honesty gate

Tree: `cursor/safe-autonomous-gates-149a` on top of `origin/main`.
Did not touch PR #10 or PR #11. Did not add Stripe. Did not remove mark-paid.

## 2.1 Trace (behavior of the path)

### Function definitions

`src/lib/actions/proposal.ts` — `completeCheckoutForProject(projectId)`

- Auth: `requireOwnedProject(projectId)` (authenticated owner only; draft grant is not enough).
- Then dynamically imports and returns `markProjectPaidAfterCheckout(projectId)`.
- No Stripe SDK, no HTTP to a processor, no env feature flag.

`src/lib/product-preview/actions.ts` — `markProjectPaidAfterCheckout(projectId)`

- Auth: `requireOwnedProject(projectId)`.
- Requires an approved product preview (`assertPreviewApproved`).
- If a latest invoice exists: `Invoice.status = "paid"`, `readyForCheckout = false`.
- Always: `Project.status = "building"`.
- Returns `testMarkPaidResult("building")` → `{ ok, status, provenance: TEST_INTERNAL_MARK_PAID, providerVerified: false }`.
- Invoice row is optional: missing invoice still sets the project to `building`.

Helper `isPaid(projectId)` (same file, not exported):

- True if `Project.status` is `"paid"` or `"building"`, or any invoice status in `paid|succeeded|complete`.
- Used by `getSalesPhase`, `getProductPreviewOverview`, and `assertExecutionUnlocked`.

`assertExecutionUnlocked(projectId)`:

- Requires approved preview **and** `isPaid`.
- **Not called by any customer or server-action caller on this tree.** Exported from `src/lib/product-preview/index.ts` only.

### Callers

| Caller | Kind | Notes |
|---|---|---|
| `CommercialProposalPhase.pay()` | UI → server action | Only runtime caller of `completeCheckoutForProject` |
| `completeCheckoutForProject` | server action | Only runtime caller of `markProjectPaidAfterCheckout` |
| `src/lib/product-preview/index.ts` | re-export | `markProjectPaidAfterCheckout` is public to other modules; no other in-repo caller |

`AppExperience` (`/start`) mounts `CommercialProposalPhase` when `getSalesPhase` returns `proposal`, and on success `onPaid()` sets phase `building` → `CustomerBuildDashboard`.

Public `/p/[token]` (`CustomerProposalPage`) can **accept** a proposal and create a `ready_for_checkout` invoice. It does **not** call `completeCheckoutForProject`.

### UI entry point

Customer `/start` → interview → `completeInterview` (Prisma user + `noro_uid`) → analysis → product preview approve → commercial phase.

Checkout card:

1. "Approve proposal & prepare checkout" (`acceptAndCheckout`) — tries operator-only `getProposal` / `approveProposal` / `sendProposal` (fail closed for customers after Step 1.5), then `acceptProposal(publicToken)`. On error it **still** sets `invoiceReady = true`.
2. "Confirm test payment" (`pay`) → `completeCheckoutForProject`.

No environment gate. No feature flag. Newly registered external users who finish interview **can** reach this button.

### State changes

| Entity | Before | After fake checkout |
|---|---|---|
| Invoice (if present) | `ready_for_checkout` / pending | `status=paid`, `readyForCheckout=false` |
| Project | `preview_approved` / proposal phase | `status=building` |
| Client phase | `proposal` | `building` (CustomerBuildDashboard) |

`getSalesPhase` then reports `phase: "building", paid: true`. The boolean `paid` means **commercially unlocked**, not provider-verified.

### Compilation / deployment (exact current behavior)

- Fake checkout does **not** invoke a compiler, CI job, Fly/Vercel deploy, or production factory.
- `canStartExecution` on the product-preview overview becomes `approved && paid` (boolean only; no component in `src/components` reads it).
- CustomerBuildDashboard mounts `BlueprintView`. Track D: `CUSTOMER_ALLOWED_BLUEPRINT_MODES = []`. Brain server actions for gated modes still `DENIED` via `requireCustomerBrainMode`.
- Therefore: fake payment **unlocks the post-sales dashboard shell** and the `building` DB flag. It does **not** currently start compilation or deployment.

### Pre-honesty claims (before this step)

- Button: "Pay deposit → Unlock Execution OS"
- Copy: "Stripe Checkout connects in production. This control records payment…"
- After: "Execution OS unlocks" / "Workers implement the approved product"
- Dashboard: "Build unlocked" / "Live sprints, workers, QA, and delivery"
- `/p/[token]`: "ready for Stripe Checkout"
- Generated commercial responsibility: "Complete Stripe payment before Execution OS unlocks"

Those claims were false on this tree.

## 2.2–2.4 Honesty changes (this step)

Schema: **not changed**. `Invoice.status` remains a free-form string. No Prisma migration.

Machine-readable provenance: `src/lib/payments/provenance.ts`

- `TEST_INTERNAL_MARK_PAID` vs `VERIFIED_EXTERNAL_PAYMENT`
- `classifyPaymentProvenance`: a `providerEventId` is required for verified; local `paid`/`building` is **never** enough
- Fake path always returns `providerVerified: false`

Visible copy (exact string):

`TEST MODE — No real payment is processed.`

Surfaces: commercial checkout card, post-pay dashboard, public proposal invoice box, public accept message.

Button: `Confirm test payment`. Dashboard pill: `Test payment confirmed`.

## 2.5 Tests

Targeted: `npx tsx --test src/lib/payments/**/*.test.ts` — 9 pass / 0 fail.

Also covered by existing `src/lib/auth/guards.test.ts` (User B cannot mark User A paid).

Full suite after change: **126 pass / 19 fail**.

The 19 failures are **PRE-EXISTING** `Missing DATABASE_URL` at `src/lib/db.ts` import (same count as unmodified `origin/main` and as Step 1.5). Step 2 added 9 passing tests and did not add failures.

## 2.6 Independent proof

Browser execution: **BLOCKED — ENVIRONMENT** (`DATABASE_URL` unset; app cannot boot against Prisma).

Code-level + targeted tests still apply.

## 2.7 Commercial risk answers

**Can a real visitor currently reach fake checkout?**
Yes. `/start` after interview + preview approval. Ownership is required (`noro_uid` owner). No processor, no flag.

**Can fake checkout unlock compilation?**
Not on this tree. `assertExecutionUnlocked` is unused. No compile runner is called from mark-paid. The customer dashboard shell opens; gated Brain compile/build modes remain `DENIED`.

**Can fake checkout unlock deployment?**
No deploy/production-factory invocation from this path. `production_factory` remains mode-gated.

**Can fake checkout create a delivery claim?**
It sets `Project.status = "building"` and opens a dashboard titled as a build surface. After this step the UI says test mode / test payment confirmed. The DB status name `building` is still a delivery-ish flag for `isPaid`/`getSalesPhase`. That is remaining risk for any future code that treats `building` as “we are delivering a paid product.”

**What exact code must later be replaced or gated when Stripe test-mode is merged?**

1. `completeCheckoutForProject` / `CommercialProposalPhase.pay` — must not client-side mark paid; create a Checkout Session instead.
2. `markProjectPaidAfterCheckout` — keep only for webhook/success after `providerEventId`, or hide behind an internal env (e.g. `NORO_ALLOW_TEST_MARK_PAID`) and remove from customer UI.
3. `isPaid` / `getSalesPhase` `paid: true` — split commercial-unlock vs `isProviderVerifiedPayment`.
4. Copy constants in `src/lib/payments/provenance.ts` — verified path may drop TEST MODE banner.
5. `acceptAndCheckout` operator calls (`getProposal`/`approveProposal`/`sendProposal`) — not Stripe, but currently a confused customer/operator mix.

**Is the fake checkout safe to keep for internal testing after real Stripe exists?**
Yes, only if it is **removed from customer `/start` UI** and gated (env or `requireInternalOperator`). Leaving the current button live beside Stripe would still let an owner mark themselves paid without a charge.

## Verdict table (filled after tests)

| Gate | Before | After | Targeted Tests | Full Suite | Independent Proof | Verdict |
|---|---|---|---|---|---|---|
| Fake checkout trace | UNKNOWN | Documented in this file | PASS (static chain) | 126 / 19 pre-existing `DATABASE_URL` | BLOCKED — ENVIRONMENT | **PASS** |
| Customer honesty label | FAIL | Exact TEST MODE string on checkout, dashboard, `/p/[token]` | PASS | same 19 | BLOCKED — ENVIRONMENT | **PASS** |
| Payment provenance | UNKNOWN | `TEST_INTERNAL_MARK_PAID`; local `paid` ≠ verified | PASS | same 19 | code-level | **PASS** |
| Commercial claim safety | FAIL | No Stripe/charge claims on this path | PASS | same 19 | BLOCKED — ENVIRONMENT | **PASS** |

Schema unchanged. Fake mark-paid behavior retained.

