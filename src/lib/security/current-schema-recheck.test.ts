import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatSecurityRecheck,
  isSecurityBarPass,
  runCurrentSchemaSecurityRecheck,
} from "./current-schema-recheck";

describe("A-G4 current-schema security recheck", () => {
  const report = runCurrentSchemaSecurityRecheck();
  const byId = Object.fromEntries(report.assertions.map((a) => [a.id, a]));

  it("inspects the Prisma schema and bootstrap that exist on this tree", () => {
    assert.equal(report.schemaPath, "prisma/schema.prisma");
    assert.equal(report.bootstrapPath, "prisma/supabase-bootstrap.sql");
    assert.ok(report.assertions.length >= 8);
    assert.equal(report.auditComplete, true);
  });

  it("records NOT_APPLICABLE for database-level RLS (app-level authz chosen)", () => {
    assert.equal(byId.db_rls_enabled.verdict, "NOT_APPLICABLE");
    assert.match(byId.db_rls_enabled.evidence, /No ENABLE ROW LEVEL SECURITY/);
    assert.match(byId.db_rls_enabled.evidence, /application-level/);
  });

  it("records PASS for User↔Project relation and Invoice.projectId", () => {
    assert.equal(byId.schema_user_project_relation.verdict, "PASS");
    assert.equal(byId.schema_invoice_project_fk.verdict, "PASS");
  });

  it("records NOT_APPLICABLE for optional Project.userId (drafts are grant-gated)", () => {
    assert.equal(byId.schema_project_userid_required.verdict, "NOT_APPLICABLE");
    assert.match(byId.schema_project_userid_required.evidence, /noro_draft/);
  });

  it("records PASS for canonical guards and getProject ownership", () => {
    assert.equal(byId.app_canonical_guards.verdict, "PASS");
    assert.equal(byId.app_get_project_ownership.verdict, "PASS");
    assert.match(
      byId.app_get_project_ownership.evidence,
      /requireProjectAccess/,
    );
  });

  it("records PASS for server actions ownership helpers", () => {
    assert.equal(byId.app_server_actions_ownership.verdict, "PASS");
    assert.match(
      byId.app_server_actions_ownership.evidence,
      /All \d+ server-action files/,
    );
  });

  it("records PASS for invoice mark-paid ownership", () => {
    assert.equal(byId.app_invoice_mark_paid_ownership.verdict, "PASS");
    assert.match(
      byId.app_invoice_mark_paid_ownership.evidence,
      /requireOwnedProject/,
    );
  });

  it("records PASS for Brain direct-call gating", () => {
    assert.equal(byId.app_brain_direct_call_gated.verdict, "PASS");
    assert.match(
      byId.app_brain_direct_call_gated.evidence,
      /CUSTOMER_ALLOWED_BLUEPRINT_MODES is empty/,
    );
  });

  it("records NOT_APPLICABLE for unused Supabase getUser (Prisma session is identity)", () => {
    assert.equal(byId.app_supabase_getuser_used.verdict, "NOT_APPLICABLE");
  });

  it("records PASS for /internal/proposals operator authz", () => {
    assert.equal(byId.route_internal_proposals_authz.verdict, "PASS");
    assert.match(
      byId.route_internal_proposals_authz.evidence,
      /requireInternalOperator/,
    );
  });

  it("records PASS for customer proposal token status gate", () => {
    assert.equal(byId.route_public_proposal_token.verdict, "PASS");
  });

  it("records PASS for public-token log redaction", () => {
    assert.equal(byId.route_public_token_log_redaction.verdict, "PASS");
    assert.match(
      byId.route_public_token_log_redaction.evidence,
      /\/p\/\[token\]/,
    );
  });

  it("classifies root middleware as NOT_APPLICABLE for authorization", () => {
    assert.equal(byId.route_middleware_is_not_authz.verdict, "NOT_APPLICABLE");
  });

  it("reports A-G4 AUDIT COMPLETE and A-G4 SECURITY BAR PASS", () => {
    assert.equal(report.failCount, 0);
    assert.equal(report.blockedCount, 0);
    assert.equal(report.securityBar, "PASS");
    assert.equal(isSecurityBarPass(report), true);
    const markdown = formatSecurityRecheck(report);
    assert.match(markdown, /A-G4 AUDIT COMPLETE/);
    assert.match(markdown, /A-G4 SECURITY BAR PASS/);
    assert.doesNotMatch(markdown, /A-G4 SECURITY BAR FAIL/);
  });
});
