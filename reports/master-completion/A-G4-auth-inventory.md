# Authorization inventory (Step 1.5)

Caller is never the UI. Server actions accept IDs from the client.

Trace shape: `caller → action → auth check → ownership check → mutation/read`

## Canonical guards (`src/lib/auth/guards.ts`)

| Helper | Pass condition | Fail |
|---|---|---|
| `requireAuthenticatedUser()` | Signed `noro_uid` cookie → Prisma `User.id` | DENIED |
| `requireProjectAccess(projectId)` | Owned (`userId` matches session) **or** unowned draft with matching `noro_draft` grant | DENIED |
| `requireOwnedProject(projectId)` | Authenticated owner only (no draft grant) | DENIED |
| `requireOwnedInvoice(invoiceId)` | Invoice exists and `requireOwnedProject(invoice.projectId)` | DENIED |
| `requireInternalOperator()` | `NORO_INTERNAL_OPERATOR_KEY` is set **and** cookie/header matches | DENIED (also if env unset) |
| `requireCustomerBrainMode(mode, projectId)` | `requireProjectAccess` **and** mode in `CUSTOMER_ALLOWED_BLUEPRINT_MODES` | DENIED |

Identity is the existing Prisma `User` from `completeInterview` (bcrypt). Not a new auth provider. Not Supabase Auth.

## Temporary internal access rule

`/internal/proposals` and internal proposal mutations require `NORO_INTERNAL_OPERATOR_KEY` via cookie `noro_op` or header `x-noro-operator-key`. If that env is unset, **all** callers are DENIED. No unauthenticated internal surface.

## `Project.userId` schema

Left nullable. Drafts exist before `completeInterview`. Application-level draft grant + owner check closes IDOR. Non-null migration is recommended later after backfill — not done in this step.

## Boundary inventory

| Caller | Action | Auth | Ownership | Effect |
|---|---|---|---|---|
| Anonymous | `createProject` | none (creates draft) | issues `noro_draft` grant | insert unowned `Project` |
| Session or draft grant | `getProject` / `saveAnswer` / `completeInterview` | cookie | `requireProjectAccess` | read/update project; completeInterview attaches `noro_uid` |
| Session or draft grant | `startBrainAnalysis` / `getAnalysisStatus` / `getBlueprint` | cookie | `requireProjectAccess` (+ `loadBlueprint`) | interview analysis only |
| Authenticated owner | `completeCheckoutForProject` / `markProjectPaidAfterCheckout` / `generateProposalForProject` | `requireAuthenticatedUser` | `requireOwnedProject` | invoice → paid, project → building, proposal generate |
| Session or draft grant | commercial workspace / proposal-scoped commercial mutations | cookie | `requireProjectAccess` via projectId or proposal.projectId | commercial read/write |
| Session or draft grant | product-preview reads/writes | cookie | `requireProjectAccess` | preview mutate |
| Customer (any, incl. owner) | gated Blueprint modes (`requireCustomerBrainMode`) | cookie + allowlist | ownership **and** empty customer allowlist | **DENIED** for all 28 modes |
| Operator | `listPendingProposals`, `getProposal`, edits, approve/reject/send, status history, unused `getPublicProposal` | `requireInternalOperator` | operator secret | internal proposal CRUD |
| Unauthenticated / customer | `/internal/proposals` | `requireInternalOperator` (via `listPendingProposals`) | — | **DENIED** (page renders no data) |
| Capability URL | `getPublicProposalForCustomer` / `acceptProposal` / `requestProposalChanges` | public token | status gate approved\|sent\|accepted | customer proposal page |
| Unknown id | any guarded helper | — | missing row | **DENIED** (fail closed) |

Gated Brain/package `"use server"` modules (intelligence, requirements, use_cases, domain_model, engineering, build_planner, product_generator, packages, factories, `getLiveOsOverview`, …) call `requireCustomerBrainMode` before load/mutate. Track D UI gating is not the security boundary.
