import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatSecurityRecheck,
  runCurrentSchemaSecurityRecheck,
} from "./current-schema-recheck";

describe("A-G4 current-schema security recheck", () => {
  const report = runCurrentSchemaSecurityRecheck();
  const byId = Object.fromEntries(report.assertions.map((a) => [a.id, a]));

  it("inspects the Prisma schema and bootstrap that exist on this tree", () => {
    assert.equal(report.schemaPath, "prisma/schema.prisma");
    assert.equal(report.bootstrapPath, "prisma/supabase-bootstrap.sql");
    assert.ok(report.assertions.length >= 8);
  });

  it("records FAIL for database-level RLS because none is defined", () => {
    assert.equal(byId.db_rls_enabled.verdict, "FAIL");
    assert.match(byId.db_rls_enabled.evidence, /No ENABLE ROW LEVEL SECURITY/);
  });

  it("records PASS for User↔Project relation and Invoice.projectId", () => {
    assert.equal(byId.schema_user_project_relation.verdict, "PASS");
    assert.equal(byId.schema_invoice_project_fk.verdict, "PASS");
  });

  it("records FAIL for optional Project.userId", () => {
    assert.equal(byId.schema_project_userid_required.verdict, "FAIL");
  });

  it("records FAIL for getProject ownership (id lookup only)", () => {
    assert.equal(byId.app_get_project_ownership.verdict, "FAIL");
  });

  it("records FAIL for server actions lacking ownership helpers", () => {
    assert.equal(byId.app_server_actions_ownership.verdict, "FAIL");
    assert.match(
      byId.app_server_actions_ownership.evidence,
      /src\/lib\/actions\/project\.ts/,
    );
    assert.match(
      byId.app_server_actions_ownership.evidence,
      /src\/lib\/product-preview\/actions\.ts/,
    );
  });

  it("records FAIL for invoice mark-paid ownership", () => {
    assert.equal(byId.app_invoice_mark_paid_ownership.verdict, "FAIL");
  });

  it("records FAIL for unused Supabase getUser authorization", () => {
    assert.equal(byId.app_supabase_getuser_used.verdict, "FAIL");
  });

  it("records FAIL for unauthenticated /internal/proposals", () => {
    assert.equal(byId.route_internal_proposals_authz.verdict, "FAIL");
  });

  it("records PASS for customer proposal token status gate", () => {
    assert.equal(byId.route_public_proposal_token.verdict, "PASS");
  });

  it("classifies root middleware as NOT_APPLICABLE for authorization", () => {
    assert.equal(byId.route_middleware_is_not_authz.verdict, "NOT_APPLICABLE");
  });

  it("does not report an all-PASS security posture on this tree", () => {
    assert.ok(report.failCount >= 6);
    const markdown = formatSecurityRecheck(report);
    assert.match(markdown, /FAIL=/);
    assert.match(markdown, /\*\*FAIL\*\* \| Database-level RLS/);
  });
});
