import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type SecurityVerdict = "PASS" | "FAIL" | "BLOCKED" | "NOT_APPLICABLE";

export type SecurityAssertion = {
  id: string;
  layer: "database-rls" | "schema" | "application-authz" | "route";
  title: string;
  verdict: SecurityVerdict;
  expected: string;
  evidence: string;
};

export type SecurityRecheckReport = {
  tree: "origin/main-equivalent";
  schemaPath: string;
  bootstrapPath: string;
  assertions: SecurityAssertion[];
  failCount: number;
  passCount: number;
  blockedCount: number;
  naCount: number;
};

const OWNERSHIP_CALL =
  /\b(requireOwnedProject|assertOwned|assertProjectAccess|requireProjectOwner|getUser\s*\(|getAuth\s*\()/;

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function walkFiles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, acc);
    else if (/\.(ts|tsx|sql|prisma)$/.test(name)) acc.push(full);
  }
  return acc;
}

function assertion(
  partial: Omit<SecurityAssertion, "verdict"> & { ok: boolean },
): SecurityAssertion {
  const { ok, ...rest } = partial;
  return { ...rest, verdict: ok ? "PASS" : "FAIL" };
}

/**
 * Static recheck of the Prisma schema and application authz that exist on
 * this tree. Does not create RLS. Does not talk to a live database.
 */
export function runCurrentSchemaSecurityRecheck(
  root = process.cwd(),
): SecurityRecheckReport {
  const schemaPath = join(root, "prisma/schema.prisma");
  const bootstrapPath = join(root, "prisma/supabase-bootstrap.sql");
  const schema = read(schemaPath);
  const bootstrap = existsSync(bootstrapPath) ? read(bootstrapPath) : "";
  const srcFiles = walkFiles(join(root, "src"));
  const srcRel = (abs: string) => relative(root, abs);

  const rlsHits = [
    ...schema.matchAll(/ROW LEVEL SECURITY|CREATE POLICY|ENABLE ROW LEVEL/gi),
    ...bootstrap.matchAll(/ROW LEVEL SECURITY|CREATE POLICY|ENABLE ROW LEVEL/gi),
  ];

  const projectUserIdOptional = /model Project[\s\S]*?userId\s+String\?/m.test(
    schema,
  );
  const userHasProjects = /model User[\s\S]*?projects\s+Project\[\]/m.test(
    schema,
  );
  const invoiceHasProjectId = /model Invoice[\s\S]*?projectId\s+String/m.test(
    schema,
  );

  const projectActions = read(join(root, "src/lib/actions/project.ts"));
  const previewActions = read(join(root, "src/lib/product-preview/actions.ts"));
  const proposalActions = read(join(root, "src/lib/actions/proposal.ts"));
  const internalPage = read(
    join(root, "src/app/internal/proposals/page.tsx"),
  );
  const middleware = read(join(root, "src/middleware.ts"));
  const supabaseAuth = read(join(root, "src/lib/supabase/auth.ts"));

  const getProjectHasOwnership =
    OWNERSHIP_CALL.test(projectActions) &&
    /export async function getProject/.test(projectActions);
  const getProjectLooksUpByIdOnly =
    /export async function getProject[\s\S]*?findUnique\(\s*\{\s*where:\s*\{\s*id:\s*projectId/.test(
      projectActions,
    );

  const markPaidHasOwnership = OWNERSHIP_CALL.test(
    previewActions.slice(
      previewActions.indexOf("markProjectPaidAfterCheckout"),
      previewActions.indexOf("markProjectPaidAfterCheckout") + 800,
    ),
  );
  const completeCheckoutHasOwnership = OWNERSHIP_CALL.test(
    proposalActions.slice(
      proposalActions.indexOf("completeCheckoutForProject"),
      proposalActions.indexOf("completeCheckoutForProject") + 400,
    ),
  );

  const listPendingHasAuthz =
    OWNERSHIP_CALL.test(proposalActions) &&
    /export async function listPendingProposals/.test(proposalActions) &&
    OWNERSHIP_CALL.test(
      proposalActions.slice(
        proposalActions.indexOf("listPendingProposals"),
        proposalActions.indexOf("listPendingProposals") + 200,
      ),
    );

  const internalPageHasAuthz = OWNERSHIP_CALL.test(internalPage);

  const getUserDefined = /export async function getUser/.test(supabaseAuth);
  const getUserImportedForAuthz = srcFiles.some((file) => {
    if (file.endsWith("supabase/auth.ts") || file.endsWith("supabase/middleware.ts")) {
      return false;
    }
    const text = read(file);
    return (
      /from ["']@\/lib\/supabase\/auth["']/.test(text) &&
      /\bgetUser\s*\(/.test(text)
    );
  });

  const serverActionFiles = srcFiles.filter((file) => {
    const text = read(file);
    return text.includes('"use server"') && /projectId/.test(text);
  });
  const serverActionsWithoutOwnership = serverActionFiles.filter(
    (file) => !OWNERSHIP_CALL.test(read(file)),
  );

  const customerTokenGate = /export async function getPublicProposalForCustomer[\s\S]*?approved", "sent", "accepted"/.test(
    proposalActions,
  );

  const assertions: SecurityAssertion[] = [
    assertion({
      id: "db_rls_enabled",
      layer: "database-rls",
      title: "Database-level RLS is enabled on Prisma-managed tables",
      expected:
        "ENABLE ROW LEVEL SECURITY / CREATE POLICY present in schema or supabase-bootstrap.sql",
      ok: rlsHits.length > 0,
      evidence:
        rlsHits.length > 0
          ? `Found ${rlsHits.length} RLS/policy hit(s).`
          : "No ENABLE ROW LEVEL SECURITY or CREATE POLICY in prisma/schema.prisma or prisma/supabase-bootstrap.sql. Postgres would allow any client with DATABASE_URL to read/write all rows.",
    }),
    assertion({
      id: "schema_user_project_relation",
      layer: "schema",
      title: "Schema models a User → Project ownership relation",
      expected: "User.projects and Project.userId exist",
      ok: userHasProjects,
      evidence: userHasProjects
        ? "User.projects Project[] and Project.user relation exist."
        : "User/Project ownership relation missing from schema.",
    }),
    assertion({
      id: "schema_project_userid_required",
      layer: "schema",
      title: "Project.userId is required (no anonymous/unowned projects)",
      expected: "Project.userId String (required)",
      ok: !projectUserIdOptional,
      evidence: projectUserIdOptional
        ? "Project.userId is String? — projects can exist with no owner. createProject() creates drafts with no userId."
        : "Project.userId is required.",
    }),
    assertion({
      id: "schema_invoice_project_fk",
      layer: "schema",
      title: "Invoice rows are tied to a Project",
      expected: "Invoice.projectId exists",
      ok: invoiceHasProjectId,
      evidence: invoiceHasProjectId
        ? "Invoice.projectId String with Project relation."
        : "Invoice is not tied to Project.",
    }),
    assertion({
      id: "app_get_project_ownership",
      layer: "application-authz",
      title: "getProject enforces caller ownership",
      expected:
        "Server action checks an authenticated owner before returning a project by id",
      ok: getProjectHasOwnership && !getProjectLooksUpByIdOnly,
      evidence: getProjectLooksUpByIdOnly
        ? "src/lib/actions/project.ts getProject() is findUnique({ where: { id: projectId } }) with no session/ownership check. Anyone who can invoke the server action and guess/obtain a project id can read it."
        : "getProject applies an ownership helper.",
    }),
    assertion({
      id: "app_server_actions_ownership",
      layer: "application-authz",
      title: "Server actions that take projectId check ownership",
      expected:
        "Each \"use server\" module that accepts projectId calls an ownership helper",
      ok: serverActionsWithoutOwnership.length === 0,
      evidence:
        serverActionsWithoutOwnership.length === 0
          ? `All ${serverActionFiles.length} server-action files with projectId include an ownership helper.`
          : `${serverActionsWithoutOwnership.length}/${serverActionFiles.length} server-action files with projectId have no ownership/session helper: ${serverActionsWithoutOwnership
              .map(srcRel)
              .sort()
              .join(", ")}`,
    }),
    assertion({
      id: "app_invoice_mark_paid_ownership",
      layer: "application-authz",
      title: "Invoice/payment mutation checks ownership",
      expected:
        "markProjectPaidAfterCheckout / completeCheckoutForProject require the caller to own the project",
      ok: markPaidHasOwnership && completeCheckoutHasOwnership,
      evidence:
        !markPaidHasOwnership || !completeCheckoutHasOwnership
          ? "completeCheckoutForProject → markProjectPaidAfterCheckout updates Invoice.status to paid and Project.status to building by projectId only. No ownership or payment-provider check."
          : "Payment mutations check ownership.",
    }),
    assertion({
      id: "app_supabase_getuser_used",
      layer: "application-authz",
      title: "Supabase getUser() is used for authorization (not only defined)",
      expected:
        "Application modules import getUser from supabase/auth and use it before mutating/reading tenant data",
      ok: getUserDefined && getUserImportedForAuthz,
      evidence: getUserDefined && !getUserImportedForAuthz
        ? "getUser() is defined in src/lib/supabase/auth.ts but is not imported by any application module. middleware.ts refreshes a session cookie when env vars exist; it does not authorize routes."
        : getUserDefined
          ? "getUser() is defined and used for authorization."
          : "getUser() is not defined.",
    }),
    assertion({
      id: "route_internal_proposals_authz",
      layer: "route",
      title: "/internal/proposals is restricted to operators",
      expected:
        "Page or listPendingProposals requires an authenticated operator identity",
      ok: internalPageHasAuthz || listPendingHasAuthz,
      evidence:
        !internalPageHasAuthz && !listPendingHasAuthz
          ? "src/app/internal/proposals/page.tsx calls listPendingProposals() with no auth check. listPendingProposals() returns all proposals. The route is customer-reachable if the URL is known."
          : "Internal proposals require operator authz.",
    }),
    assertion({
      id: "route_public_proposal_token",
      layer: "route",
      title: "Customer proposal URL is token-gated to published statuses",
      expected:
        "getPublicProposalForCustomer only returns approved/sent/accepted",
      ok: customerTokenGate,
      evidence: customerTokenGate
        ? "src/app/p/[token] uses getPublicProposalForCustomer, which requires status in approved|sent|accepted. Capability URL, not session ownership."
        : "Customer public proposal loader does not restrict status.",
    }),
    {
      id: "route_middleware_is_not_authz",
      layer: "route",
      title: "Root middleware does not authorize application routes",
      verdict: "NOT_APPLICABLE",
      expected:
        "If this were an authz control, it would reject unauthenticated access to tenant data",
      evidence: /updateSession/.test(middleware) && !OWNERSHIP_CALL.test(middleware)
        ? "src/middleware.ts only calls updateSession(). Missing Supabase env skips session refresh. Middleware is not an authorization gate, so this control is NOT_APPLICABLE."
        : "src/middleware.ts shape unexpected; still not treated as an authorization control.",
    },
  ];

  const passCount = assertions.filter((a) => a.verdict === "PASS").length;
  const failCount = assertions.filter((a) => a.verdict === "FAIL").length;
  const blockedCount = assertions.filter((a) => a.verdict === "BLOCKED").length;
  const naCount = assertions.filter((a) => a.verdict === "NOT_APPLICABLE").length;

  return {
    tree: "origin/main-equivalent",
    schemaPath: relative(root, schemaPath),
    bootstrapPath: relative(root, bootstrapPath),
    assertions,
    failCount,
    passCount,
    blockedCount,
    naCount,
  };
}

export function formatSecurityRecheck(report: SecurityRecheckReport): string {
  const lines = [
    `# A-G4 current-schema security recheck`,
    ``,
    `Tree: ${report.tree}`,
    `Schema: ${report.schemaPath}`,
    `Bootstrap: ${report.bootstrapPath}`,
    `PASS=${report.passCount} FAIL=${report.failCount} BLOCKED=${report.blockedCount} NOT_APPLICABLE=${report.naCount}`,
    ``,
    `| ID | Layer | Verdict | Title |`,
    `|---|---|---|---|`,
    ...report.assertions.map(
      (a) => `| ${a.id} | ${a.layer} | **${a.verdict}** | ${a.title} |`,
    ),
    ``,
    `## Evidence`,
    ...report.assertions.flatMap((a) => [
      `### ${a.id} — ${a.verdict}`,
      ``,
      `Expected: ${a.expected}`,
      ``,
      a.evidence,
      ``,
    ]),
  ];
  return lines.join("\n");
}
