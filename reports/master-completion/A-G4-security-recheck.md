# A-G4 current-schema security recheck

Tree: origin/main-equivalent
Schema: prisma/schema.prisma
Bootstrap: prisma/supabase-bootstrap.sql
PASS=3 FAIL=7 BLOCKED=0 NOT_APPLICABLE=1

| ID | Layer | Verdict | Title |
|---|---|---|---|
| db_rls_enabled | database-rls | **FAIL** | Database-level RLS is enabled on Prisma-managed tables |
| schema_user_project_relation | schema | **PASS** | Schema models a User → Project ownership relation |
| schema_project_userid_required | schema | **FAIL** | Project.userId is required (no anonymous/unowned projects) |
| schema_invoice_project_fk | schema | **PASS** | Invoice rows are tied to a Project |
| app_get_project_ownership | application-authz | **FAIL** | getProject enforces caller ownership |
| app_server_actions_ownership | application-authz | **FAIL** | Server actions that take projectId check ownership |
| app_invoice_mark_paid_ownership | application-authz | **FAIL** | Invoice/payment mutation checks ownership |
| app_supabase_getuser_used | application-authz | **FAIL** | Supabase getUser() is used for authorization (not only defined) |
| route_internal_proposals_authz | route | **FAIL** | /internal/proposals is restricted to operators |
| route_public_proposal_token | route | **PASS** | Customer proposal URL is token-gated to published statuses |
| route_middleware_is_not_authz | route | **NOT_APPLICABLE** | Root middleware does not authorize application routes |

## Evidence
### db_rls_enabled — FAIL

Expected: ENABLE ROW LEVEL SECURITY / CREATE POLICY present in schema or supabase-bootstrap.sql

No ENABLE ROW LEVEL SECURITY or CREATE POLICY in prisma/schema.prisma or prisma/supabase-bootstrap.sql. Postgres would allow any client with DATABASE_URL to read/write all rows.

### schema_user_project_relation — PASS

Expected: User.projects and Project.userId exist

User.projects Project[] and Project.user relation exist.

### schema_project_userid_required — FAIL

Expected: Project.userId String (required)

Project.userId is String? — projects can exist with no owner. createProject() creates drafts with no userId.

### schema_invoice_project_fk — PASS

Expected: Invoice.projectId exists

Invoice.projectId String with Project relation.

### app_get_project_ownership — FAIL

Expected: Server action checks an authenticated owner before returning a project by id

src/lib/actions/project.ts getProject() is findUnique({ where: { id: projectId } }) with no session/ownership check. Anyone who can invoke the server action and guess/obtain a project id can read it.

### app_server_actions_ownership — FAIL

Expected: Each "use server" module that accepts projectId calls an ownership helper

33/34 server-action files with projectId have no ownership/session helper: src/lib/actions/brain.ts, src/lib/actions/build-planner.ts, src/lib/actions/commercial.ts, src/lib/actions/domain-model.ts, src/lib/actions/engineering-brain.ts, src/lib/actions/engineering.ts, src/lib/actions/intelligence.ts, src/lib/actions/project.ts, src/lib/actions/proposal.ts, src/lib/actions/requirements.ts, src/lib/actions/use-cases.ts, src/lib/ai-factory/actions/index.ts, src/lib/api-package/actions/index.ts, src/lib/backend-package/actions/index.ts, src/lib/build-agent/actions/index.ts, src/lib/claude-package/actions/index.ts, src/lib/control-center/actions/index.ts, src/lib/cursor-package/actions/index.ts, src/lib/database-package/actions/index.ts, src/lib/execution-os/actions/index.ts, src/lib/execution-sandbox/actions/index.ts, src/lib/frontend-package/actions/index.ts, src/lib/github-package/actions/index.ts, src/lib/implementation-factory/actions/index.ts, src/lib/knowledge-graph/actions/index.ts, src/lib/package-orchestrator/actions/index.ts, src/lib/product-generator/actions/index.ts, src/lib/product-preview/actions.ts, src/lib/product/actions.ts, src/lib/production-factory/actions/index.ts, src/lib/project-assembly/actions/index.ts, src/lib/qa-package/actions/index.ts, src/lib/universal-artifact-generator/actions/index.ts

### app_invoice_mark_paid_ownership — FAIL

Expected: markProjectPaidAfterCheckout / completeCheckoutForProject require the caller to own the project

completeCheckoutForProject → markProjectPaidAfterCheckout updates Invoice.status to paid and Project.status to building by projectId only. No ownership or payment-provider check.

### app_supabase_getuser_used — FAIL

Expected: Application modules import getUser from supabase/auth and use it before mutating/reading tenant data

getUser() is defined in src/lib/supabase/auth.ts but is not imported by any application module. middleware.ts refreshes a session cookie when env vars exist; it does not authorize routes.

### route_internal_proposals_authz — FAIL

Expected: Page or listPendingProposals requires an authenticated operator identity

src/app/internal/proposals/page.tsx calls listPendingProposals() with no auth check. listPendingProposals() returns all proposals. The route is customer-reachable if the URL is known.

### route_public_proposal_token — PASS

Expected: getPublicProposalForCustomer only returns approved/sent/accepted

src/app/p/[token] uses getPublicProposalForCustomer, which requires status in approved|sent|accepted. Capability URL, not session ownership.

### route_middleware_is_not_authz — NOT_APPLICABLE

Expected: If this were an authz control, it would reject unauthenticated access to tenant data

src/middleware.ts only calls updateSession(). Missing Supabase env skips session refresh. Middleware is not an authorization gate, so this control is NOT_APPLICABLE.

## Layer summary

- **Database RLS:** none. Any holder of `DATABASE_URL` can read/write all tables.
- **Schema:** User↔Project relation exists; `Project.userId` is optional; Invoice belongs to Project.
- **Application authz:** server actions take `projectId` (or proposal id) with no caller ownership check. `getUser()` is unused outside Supabase helpers.
- **Routes:** `/internal/proposals` lists all proposals with no operator auth. `/p/[token]` is token + status gated (PASS).

## Customer-reachable actions lacking ownership checks (non-exhaustive)

- `createProject` / `getProject` / `saveAnswer` / `completeInterview`
- `completeCheckoutForProject` → `markProjectPaidAfterCheckout`
- Brain/package `"use server"` modules listed in `app_server_actions_ownership` evidence
- `getLiveOsOverview(projectId)`

## What this gate did not do

Did not add RLS. Did not add ownership helpers. Did not merge PR #10/#11. Recheck only.

## Gate verdict

Recheck **executed and honest**. Security posture is **not closed**: FAIL assertions remain. Overall A-G4 proof: **FAIL** as a security bar, **PASS** as a completed recheck artifact.

## Tests

**Targeted:** `npx tsx --test src/lib/security/**/*.test.ts` — 12 pass / 0 fail.

**Full suite after change:** 91 pass / 19 fail.

**Full suite on unmodified `origin/main` (same environment, no DATABASE_URL):** 79 pass / 19 fail.

The 19 failures are **PRE-EXISTING**: `Error: Missing DATABASE_URL` at `src/lib/db.ts` import time in session/action test files. A-G4 added 12 passing tests and did not add failures.
