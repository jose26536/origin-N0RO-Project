# A-G4 current-schema security recheck

Tree: origin/main-equivalent
Schema: prisma/schema.prisma
Bootstrap: prisma/supabase-bootstrap.sql
PASS=10 FAIL=0 BLOCKED=0 NOT_APPLICABLE=4

A-G4 AUDIT COMPLETE
A-G4 SECURITY BAR PASS

These two lines are distinct:

- **A-G4 AUDIT COMPLETE** — the static recheck ran and recorded evidence for every control.
- **A-G4 SECURITY BAR PASS** — `failCount=0` and `blockedCount=0` (PASS and NOT_APPLICABLE only). Step 1.5 is not complete unless this second line is PASS.

| ID | Layer | Verdict | Title |
|---|---|---|---|
| db_rls_enabled | database-rls | **NOT_APPLICABLE** | Database-level RLS is enabled on Prisma-managed tables |
| schema_user_project_relation | schema | **PASS** | Schema models a User → Project ownership relation |
| schema_project_userid_required | schema | **NOT_APPLICABLE** | Project.userId is required (no anonymous/unowned projects) |
| schema_invoice_project_fk | schema | **PASS** | Invoice rows are tied to a Project |
| app_canonical_guards | application-authz | **PASS** | Canonical fail-closed ownership guards exist |
| app_get_project_ownership | application-authz | **PASS** | getProject enforces caller ownership |
| app_server_actions_ownership | application-authz | **PASS** | Server actions that take projectId check ownership |
| app_invoice_mark_paid_ownership | application-authz | **PASS** | Invoice/payment mutation checks ownership |
| app_brain_direct_call_gated | application-authz | **PASS** | Gated Brain/Blueprint modes cannot be invoked by direct server-action call |
| app_supabase_getuser_used | application-authz | **NOT_APPLICABLE** | Supabase getUser() is used for authorization (not only defined) |
| route_internal_proposals_authz | route | **PASS** | /internal/proposals is restricted to operators |
| route_public_proposal_token | route | **PASS** | Customer proposal URL is token-gated to published statuses |
| route_public_token_log_redaction | route | **PASS** | Public proposal tokens are not written to request logs |
| route_middleware_is_not_authz | route | **NOT_APPLICABLE** | Root middleware does not authorize application routes |

## Evidence

### db_rls_enabled — NOT_APPLICABLE

Expected: If Postgres RLS were the tenant control, ENABLE ROW LEVEL SECURITY / CREATE POLICY would be required

No ENABLE ROW LEVEL SECURITY or CREATE POLICY in prisma/schema.prisma or prisma/supabase-bootstrap.sql. RLS was not invented for this gate. Tenant isolation is application-level via src/lib/auth/guards.ts (fail closed). A holder of DATABASE_URL is an operator credential, not a customer IDOR path.

### schema_user_project_relation — PASS

Expected: User.projects and Project.userId exist

User.projects Project[] and Project.user relation exist.

### schema_project_userid_required — NOT_APPLICABLE

Expected: Either Project.userId is required, or unowned drafts are grant-gated and owned rows are session-gated

Project.userId remains String? because createProject() inserts drafts before completeInterview. requireProjectAccess allows unowned rows only with a matching signed noro_draft grant. requireOwnedProject rejects unowned rows. Schema non-null migration is recommended after backfill, not required to close the IDOR.

### schema_invoice_project_fk — PASS

Expected: Invoice.projectId exists

Invoice.projectId String with Project relation.

### app_canonical_guards — PASS

Expected: requireAuthenticatedUser / requireProjectAccess / requireOwnedProject / requireOwnedInvoice / requireInternalOperator / requireCustomerBrainMode throw DENIED

src/lib/auth/guards.ts exports the canonical helpers. Unowned drafts require a matching signed draft grant; owned rows require the session userId.

### app_get_project_ownership — PASS

Expected: Server action checks an authenticated owner or matching draft grant before returning a project by id

src/lib/actions/project.ts getProject() calls requireProjectAccess(projectId) before findUnique.

### app_server_actions_ownership — PASS

Expected: Each "use server" module that accepts projectId calls a canonical ownership helper

All 34 server-action files with projectId include an ownership helper.

### app_invoice_mark_paid_ownership — PASS

Expected: markProjectPaidAfterCheckout / completeCheckoutForProject require the caller to own the project

Both markProjectPaidAfterCheckout and completeCheckoutForProject call requireOwnedProject(projectId) (authenticated owner only; draft grants are not sufficient).

### app_brain_direct_call_gated — PASS

Expected: requireCustomerBrainMode on gated modules AND CUSTOMER_ALLOWED_BLUEPRINT_MODES is empty

CUSTOMER_ALLOWED_BLUEPRINT_MODES is empty. Gated Brain/package server actions call requireCustomerBrainMode (ownership + allowlist). Interview analysis (brain.ts) remains requireProjectAccess-only because it is a customer /start path.

### app_supabase_getuser_used — NOT_APPLICABLE

Expected: If Supabase Auth were the identity primitive, application modules would import getUser before tenant reads/writes

getUser() remains defined in src/lib/supabase/auth.ts but unused. Customer identity on this tree is Prisma User + signed noro_uid cookie (requireAuthenticatedUser). Unused Supabase getUser is expected, not a remaining IDOR.

### route_internal_proposals_authz — PASS

Expected: listPendingProposals requires requireInternalOperator; missing NORO_INTERNAL_OPERATOR_KEY fails closed

listPendingProposals() calls requireInternalOperator(). If NORO_INTERNAL_OPERATOR_KEY is unset, all callers are DENIED. The page catches errors and renders DENIED with no proposal data.

### route_public_proposal_token — PASS

Expected: getPublicProposalForCustomer only returns approved/sent/accepted

src/app/p/[token] uses getPublicProposalForCustomer, which requires status in approved|sent|accepted. Capability URL, not session ownership.

### route_public_token_log_redaction — PASS

Expected: logRequest sanitizes /p/<token> to /p/[token] before emitting; middleware uses logRequest

src/lib/obs/log.ts sanitizeLogPath rewrites /p/<value> to /p/[token]. middleware.ts logs pathname only via logRequest.

### route_middleware_is_not_authz — NOT_APPLICABLE

Expected: If this were an authz control, it would reject unauthenticated access to tenant data

src/middleware.ts refreshes a Supabase session cookie when env vars exist and emits a request log. It is not an authorization gate. Tenant authz is in server actions via canonical guards, so this control is NOT_APPLICABLE.

## Layer summary

- **Database RLS:** none, and not invented. Application-level fail-closed guards are the tenant control. `DATABASE_URL` remains an operator credential.
- **Schema:** User↔Project relation exists; `Project.userId` stays optional for the draft-before-account workflow; unowned drafts require a signed `noro_draft` grant. Invoice belongs to Project.
- **Application authz:** canonical helpers in `src/lib/auth/guards.ts`. Every `"use server"` module that accepts `projectId` calls one. Gated Brain modes additionally require `CUSTOMER_ALLOWED_BLUEPRINT_MODES` (currently empty).
- **Routes:** `/internal/proposals` requires `NORO_INTERNAL_OPERATOR_KEY` (fail closed if unset). `/p/[token]` remains token + status gated. Request logs redact `/p/<token>` to `/p/[token]`.

## Negative proofs (Step 1.5)

| Proof | Result |
|---|---|
| User B reads/mutates User A's project | DENIED |
| User B marks User A's invoice/project paid | DENIED |
| Owner invokes gated Brain mode (`production_factory`) by direct helper call | DENIED |
| Unauthenticated / customer `/internal/proposals` (`requireInternalOperator`) | DENIED |
| `logRequest({ path: "/p/SECRET_TOKEN_VALUE" })` | log does not contain `SECRET_TOKEN_VALUE`; path is `/p/[token]` |

## What this gate did not do

Did not add Postgres RLS. Did not migrate `Project.userId` to non-null. Did not add a new auth provider or operator product. Did not merge PR #10/#11. Did not start Step 2.

## Gate verdict

Recheck **executed**. Security bar is **closed** on the Step 1.5 defects: FAIL assertions are gone.

- A-G4 AUDIT COMPLETE
- A-G4 SECURITY BAR PASS

## Tests

**Targeted:** `npx tsx --test src/lib/security/**/*.test.ts src/lib/auth/**/*.test.ts src/lib/obs/**/*.test.ts src/lib/brain/customer-mode-gate.test.ts` — 35 pass / 0 fail.

**Full suite after change:** 117 pass / 19 fail.

**Full suite on unmodified `origin/main` (same environment, no DATABASE_URL):** 79 pass / 19 fail.

The 19 failures are **PRE-EXISTING**: `Error: Missing DATABASE_URL` at `src/lib/db.ts` import time in package/session test files that import Prisma at module load. Same count as unmodified `origin/main`. Step 1.5 added passing authorization tests and did not add failures.

## Remaining caveats

- Holders of `DATABASE_URL` can still read/write all rows at the SQL layer. That is operator access, not customer IDOR.
- `/p/[publicToken]` remains a capability URL (anyone with the token can view/accept/request-changes for published statuses). The token is no longer written to request logs.
- `completeCheckoutForProject` / `markProjectPaidAfterCheckout` now require ownership but are still a fake checkout path (Step 2 is not started).
- `NORO_INTERNAL_OPERATOR_KEY` is a shared secret, not per-operator identity. If unset, internals are DENIED.
- `Project.userId` schema hardening (non-null after backfill) is still recommended, not done.

## `Project.userId` schema recommendation

**Recommended later, not in this step.** Drafts are created before `completeInterview`. Making the column required would break that workflow unless drafts are modeled differently. Application-level grant + owner checks close the IDOR without a migration.
