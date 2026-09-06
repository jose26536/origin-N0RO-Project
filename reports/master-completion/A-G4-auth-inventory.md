# Authorization inventory (Step 1.5)

Caller is never the UI. Server actions accept IDs from the client.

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

`/internal/proposals` and internal proposal mutations require `NORO_INTERNAL_OPERATOR_KEY`. If that env is unset, **all** callers are DENIED. No unauthenticated internal surface.

## `Project.userId` schema

Left nullable. Drafts exist before `completeInterview`. Application-level draft grant + owner check closes IDOR. Non-null migration is recommended later after backfill — not done in this step.
