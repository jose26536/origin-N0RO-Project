import type { SandboxInputs, SuiteResult, VerificationCheck } from "../types";

/** Architecture-level build verification plan — deterministic, no shell execution. */
export function verifyBuild(input: SandboxInputs): SuiteResult {
  const checks: VerificationCheck[] = [];
  const cursor = input.cursorPackage;
  const readiness = input.projectSpecification.specification.readiness.overall;

  checks.push(
    check(
      "build-install",
      "Build",
      "npm install readiness",
      readiness >= 40,
      `Spec readiness ${readiness}% — dependency install plan grounded`,
      "spec.readiness",
    ),
  );
  checks.push(
    check(
      "build-test",
      "Build",
      "npm test readiness",
      Boolean(cursor?.verification.verificationChecklist.length) ||
        Boolean(input.qaPackage),
      cursor
        ? `${cursor.verification.verificationChecklist.length} verification checks declared`
        : input.qaPackage
          ? "QA package surfaces available for test plan"
          : "No verification checklist or QA package",
      "cursor.verification|qa",
    ),
  );
  checks.push(
    check(
      "build-build",
      "Build",
      "npm build readiness",
      Boolean(input.buildPlan?.phases.length) || readiness >= 50,
      input.buildPlan
        ? `${input.buildPlan.phases.length} build phases planned`
        : `Spec readiness ${readiness}%`,
      "buildPlan.phases",
    ),
  );
  checks.push(
    check(
      "build-tsc",
      "Build",
      "tsc typecheck gate",
      (cursor?.validation.filter((v) => v.severity === "error").length ?? 0) === 0,
      "Cursor package has no blocking validation errors (type integrity proxy)",
      "cursor.validation",
    ),
  );
  checks.push(
    check(
      "build-eslint",
      "Build",
      "eslint architecture lint gate",
      (input.projectSpecification.specification.validation.filter(
        (v) => v.severity === "error",
      ).length ?? 0) === 0,
      "Project Specification has no error-level assembly validation issues",
      "spec.validation",
    ),
  );

  return suite("build", "Build Verification", checks);
}

function check(
  id: string,
  category: string,
  name: string,
  pass: boolean,
  detail: string,
  auditableRef: string,
  warn = false,
): VerificationCheck {
  return {
    id,
    category,
    name,
    result: pass ? "PASS" : warn ? "WARN" : "FAIL",
    detail,
    auditableRef,
  };
}

function suite(id: string, name: string, checks: VerificationCheck[]): SuiteResult {
  const failed = checks.filter((c) => c.result === "FAIL");
  const warned = checks.filter((c) => c.result === "WARN");
  const result =
    failed.length > 0 ? "FAIL" : warned.length > 0 ? "WARN" : "PASS";
  return {
    id,
    name,
    result,
    checks,
    summary: `${result}: ${checks.filter((c) => c.result === "PASS").length}/${checks.length} passed`,
  };
}

export { check, suite };
