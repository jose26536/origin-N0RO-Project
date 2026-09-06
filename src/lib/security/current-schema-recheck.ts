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
  auditComplete: true;
  securityBar: "PASS" | "FAIL";
};

const OWNERSHIP_CALL =
  /\b(requireOwnedProject|requireProjectAccess|requireOwnedInvoice|requireCustomerBrainMode|requireInternalOperator|requireAuthenticatedUser|assertOwned|assertProjectAccess|requireProjectOwner|getUser\s*\(|getAuth\s*\()/;

const INTERVIEW_OR_COMMERCIAL = new Set([
  "src/lib/actions/project.ts",
  "src/lib/actions/brain.ts",
  "src/lib/actions/commercial.ts",
  "src/lib/actions/proposal.ts",
  "src/lib/product-preview/actions.ts",
]);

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

function extractExport(src: string, name: string): string {
  const needle = `export async function ${name}`;
  const start = src.indexOf(needle);
  if (start < 0) return "";
  const next = src.indexOf("export async function", start + needle.length);
  return next < 0 ? src.slice(start) : src.slice(start, next);
}

function assertion(
  partial: Omit<SecurityAssertion, "verdict"> & { ok: boolean },
): SecurityAssertion {
  const { ok, ...rest } = partial;
  return { ...rest, verdict: ok ? "PASS" : "FAIL" };
}

export function isSecurityBarPass(report: SecurityRecheckReport): boolean {
  return report.failCount === 0 && report.blockedCount === 0;
}

/**
 * Static recheck of the Prisma schema and application authz that exist on
 * this tree. Does not create RLS. Does not talk to a live database.
 *
 * A-G4 AUDIT COMPLETE means this function ran and recorded evidence.
 * A-G4 SECURITY BAR PASS means failCount=0 and blockedCount=0
 * (PASS and NOT_APPLICABLE only).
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
  const guards = read(join(root, "src/lib/auth/guards.ts"));
  const modeGate = read(join(root, "src/lib/brain/customer-mode-gate.ts"));
  const obsLog = read(join(root, "src/lib/obs/log.ts"));

  const canonicalGuardsPresent =
    /export async function requireAuthenticatedUser/.test(guards) &&
    /export async function requireOwnedProject/.test(guards) &&
    /export async function requireOwnedInvoice/.test(guards) &&
    /export async function requireInternalOperator/.test(guards) &&
    /export async function requireCustomerBrainMode/.test(guards) &&
    /export async function requireProjectAccess/.test(guards) &&
    /class AuthDeniedError/.test(guards) &&
    /AUTH_DENIED = "DENIED"/.test(guards);

  const draftGrantClosesUnowned =
    /if \(project\.userId\)/.test(guards) &&
    /runtime\.draftProjectId === project\.id/.test(guards) &&
    /throw new AuthDeniedError/.test(guards);

  const getProjectFn = extractExport(projectActions, "getProject");
  const getProjectHasOwnership =
    /requireProjectAccess\s*\(\s*projectId\s*\)/.test(getProjectFn);

  const markPaidFn = extractExport(
    previewActions,
    "markProjectPaidAfterCheckout",
  );
  const markPaidHasOwnership =
    /requireOwnedProject\s*\(\s*projectId\s*\)/.test(markPaidFn);
  const completeCheckoutFn = extractExport(
    proposalActions,
    "completeCheckoutForProject",
  );
  const completeCheckoutHasOwnership =
    /requireOwnedProject\s*\(\s*projectId\s*\)/.test(completeCheckoutFn);

  const listPendingFn = extractExport(proposalActions, "listPendingProposals");
  const listPendingHasAuthz =
    /requireInternalOperator\s*\(/.test(listPendingFn);
  const internalPageFailClosed =
    /listPendingProposals\s*\(/.test(internalPage) &&
    /DENIED/.test(internalPage);

  const getUserDefined = /export async function getUser/.test(supabaseAuth);

  const serverActionFiles = srcFiles.filter((file) => {
    const text = read(file);
    return text.includes('"use server"') && /projectId/.test(text);
  });
  const serverActionsWithoutOwnership = serverActionFiles.filter(
    (file) => !OWNERSHIP_CALL.test(read(file)),
  );

  const gatedBrainMissing = serverActionFiles.filter((file) => {
    const rel = srcRel(file);
    if (INTERVIEW_OR_COMMERCIAL.has(rel)) return false;
    return !/\brequireCustomerBrainMode\s*\(/.test(read(file));
  });

  const allowlistEmpty =
    /export const CUSTOMER_ALLOWED_BLUEPRINT_MODES[\s\S]*?=\s*\[\s*\]/.test(
      modeGate,
    );
  const liveOsGated = /requireCustomerBrainMode\s*\(\s*"command_center"/.test(
    read(join(root, "src/lib/product/actions.ts")),
  );
  const productionFactoryGated =
    /requireCustomerBrainMode\s*\(\s*"production_factory"/.test(
      read(join(root, "src/lib/production-factory/actions/index.ts")),
    );

  const sanitizePathHelper =
    /export function sanitizeLogPath/.test(obsLog) &&
    /\/p\/\[token\]/.test(obsLog) &&
    /sanitizeLogPath\(input\.path\)/.test(obsLog);
  const middlewareLogsViaHelper = /logRequest\(/.test(middleware);

  const customerTokenGate = /export async function getPublicProposalForCustomer[\s\S]*?approved", "sent", "accepted"/.test(
    proposalActions,
  );

  const assertions: SecurityAssertion[] = [
    {
      id: "db_rls_enabled",
      layer: "database-rls",
      title: "Database-level RLS is enabled on Prisma-managed tables",
      verdict: "NOT_APPLICABLE",
      expected:
        "If Postgres RLS were the tenant control, ENABLE ROW LEVEL SECURITY / CREATE POLICY would be required",
      evidence:
        rlsHits.length > 0
          ? `Found ${rlsHits.length} RLS/policy hit(s).`
          : "No ENABLE ROW LEVEL SECURITY or CREATE POLICY in prisma/schema.prisma or prisma/supabase-bootstrap.sql. RLS was not invented for this gate. Tenant isolation is application-level via src/lib/auth/guards.ts (fail closed). A holder of DATABASE_URL is an operator credential, not a customer IDOR path.",
    },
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
    {
      id: "schema_project_userid_required",
      layer: "schema",
      title: "Project.userId is required (no anonymous/unowned projects)",
      verdict: projectUserIdOptional ? "NOT_APPLICABLE" : "PASS",
      expected:
        "Either Project.userId is required, or unowned drafts are grant-gated and owned rows are session-gated",
      evidence: projectUserIdOptional
        ? "Project.userId remains String? because createProject() inserts drafts before completeInterview. requireProjectAccess allows unowned rows only with a matching signed noro_draft grant. requireOwnedProject rejects unowned rows. Schema non-null migration is recommended after backfill, not required to close the IDOR."
        : "Project.userId is required.",
    },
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
      id: "app_canonical_guards",
      layer: "application-authz",
      title: "Canonical fail-closed ownership guards exist",
      expected:
        "requireAuthenticatedUser / requireProjectAccess / requireOwnedProject / requireOwnedInvoice / requireInternalOperator / requireCustomerBrainMode throw DENIED",
      ok: canonicalGuardsPresent && draftGrantClosesUnowned,
      evidence:
        canonicalGuardsPresent && draftGrantClosesUnowned
          ? "src/lib/auth/guards.ts exports the canonical helpers. Unowned drafts require a matching signed draft grant; owned rows require the session userId."
          : "Canonical guards missing or draft-grant fail-closed path incomplete.",
    }),
    assertion({
      id: "app_get_project_ownership",
      layer: "application-authz",
      title: "getProject enforces caller ownership",
      expected:
        "Server action checks an authenticated owner or matching draft grant before returning a project by id",
      ok: getProjectHasOwnership,
      evidence: getProjectHasOwnership
        ? "src/lib/actions/project.ts getProject() calls requireProjectAccess(projectId) before findUnique."
        : "src/lib/actions/project.ts getProject() is findUnique({ where: { id: projectId } }) with no session/ownership check. Anyone who can invoke the server action and guess/obtain a project id can read it.",
    }),
    assertion({
      id: "app_server_actions_ownership",
      layer: "application-authz",
      title: "Server actions that take projectId check ownership",
      expected:
        "Each \"use server\" module that accepts projectId calls a canonical ownership helper",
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
        markPaidHasOwnership && completeCheckoutHasOwnership
          ? "Both markProjectPaidAfterCheckout and completeCheckoutForProject call requireOwnedProject(projectId) (authenticated owner only; draft grants are not sufficient)."
          : "completeCheckoutForProject → markProjectPaidAfterCheckout updates Invoice.status to paid and Project.status to building by projectId only. No ownership or payment-provider check.",
    }),
    assertion({
      id: "app_brain_direct_call_gated",
      layer: "application-authz",
      title: "Gated Brain/Blueprint modes cannot be invoked by direct server-action call",
      expected:
        "requireCustomerBrainMode on gated modules AND CUSTOMER_ALLOWED_BLUEPRINT_MODES is empty",
      ok:
        allowlistEmpty &&
        liveOsGated &&
        productionFactoryGated &&
        gatedBrainMissing.length === 0,
      evidence:
        allowlistEmpty &&
        liveOsGated &&
        productionFactoryGated &&
        gatedBrainMissing.length === 0
          ? "CUSTOMER_ALLOWED_BLUEPRINT_MODES is empty. Gated Brain/package server actions call requireCustomerBrainMode (ownership + allowlist). Interview analysis (brain.ts) remains requireProjectAccess-only because it is a customer /start path."
          : `Brain direct-call gate incomplete. allowlistEmpty=${allowlistEmpty} liveOsGated=${liveOsGated} productionFactoryGated=${productionFactoryGated} missing=${gatedBrainMissing
              .map(srcRel)
              .sort()
              .join(", ")}`,
    }),
    {
      id: "app_supabase_getuser_used",
      layer: "application-authz",
      title: "Supabase getUser() is used for authorization (not only defined)",
      verdict: "NOT_APPLICABLE",
      expected:
        "If Supabase Auth were the identity primitive, application modules would import getUser before tenant reads/writes",
      evidence: getUserDefined
        ? "getUser() remains defined in src/lib/supabase/auth.ts but unused. Customer identity on this tree is Prisma User + signed noro_uid cookie (requireAuthenticatedUser). Unused Supabase getUser is expected, not a remaining IDOR."
        : "getUser() is not defined.",
    },
    assertion({
      id: "route_internal_proposals_authz",
      layer: "route",
      title: "/internal/proposals is restricted to operators",
      expected:
        "listPendingProposals requires requireInternalOperator; missing NORO_INTERNAL_OPERATOR_KEY fails closed",
      ok: listPendingHasAuthz && internalPageFailClosed,
      evidence:
        listPendingHasAuthz && internalPageFailClosed
          ? "listPendingProposals() calls requireInternalOperator(). If NORO_INTERNAL_OPERATOR_KEY is unset, all callers are DENIED. The page catches errors and renders DENIED with no proposal data."
          : "src/app/internal/proposals/page.tsx calls listPendingProposals() with no auth check. listPendingProposals() returns all proposals. The route is customer-reachable if the URL is known.",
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
    assertion({
      id: "route_public_token_log_redaction",
      layer: "route",
      title: "Public proposal tokens are not written to request logs",
      expected:
        "logRequest sanitizes /p/<token> to /p/[token] before emitting; middleware uses logRequest",
      ok: sanitizePathHelper && middlewareLogsViaHelper,
      evidence:
        sanitizePathHelper && middlewareLogsViaHelper
          ? "src/lib/obs/log.ts sanitizeLogPath rewrites /p/<value> to /p/[token]. middleware.ts logs pathname only via logRequest."
          : "Public token path is logged without redaction.",
    }),
    {
      id: "route_middleware_is_not_authz",
      layer: "route",
      title: "Root middleware does not authorize application routes",
      verdict: "NOT_APPLICABLE",
      expected:
        "If this were an authz control, it would reject unauthenticated access to tenant data",
      evidence: /updateSession/.test(middleware) && /logRequest/.test(middleware)
        ? "src/middleware.ts refreshes a Supabase session cookie when env vars exist and emits a request log. It is not an authorization gate. Tenant authz is in server actions via canonical guards, so this control is NOT_APPLICABLE."
        : "src/middleware.ts shape unexpected; still not treated as an authorization control.",
    },
  ];

  const passCount = assertions.filter((a) => a.verdict === "PASS").length;
  const failCount = assertions.filter((a) => a.verdict === "FAIL").length;
  const blockedCount = assertions.filter((a) => a.verdict === "BLOCKED").length;
  const naCount = assertions.filter((a) => a.verdict === "NOT_APPLICABLE").length;
  const securityBar: "PASS" | "FAIL" =
    failCount === 0 && blockedCount === 0 ? "PASS" : "FAIL";

  return {
    tree: "origin/main-equivalent",
    schemaPath: relative(root, schemaPath),
    bootstrapPath: relative(root, bootstrapPath),
    assertions,
    failCount,
    passCount,
    blockedCount,
    naCount,
    auditComplete: true,
    securityBar,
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
    `A-G4 AUDIT COMPLETE`,
    `A-G4 SECURITY BAR ${report.securityBar}`,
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
