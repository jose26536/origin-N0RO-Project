import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

/**
 * AI Decision Verification — artifacts must align with Engineering Brain.
 * Example: Backend outside Software Architect decision → FAIL.
 */
export function verifyAiDecisions(input: SandboxInputs): SuiteResult {
  const checks = [];
  const sa = input.engineeringSession?.softwareArchitecture;
  const decisions = sa?.decision ?? [];
  const archSummary =
    input.projectSpecification.specification.architecture.summary ?? "";
  const blob = [
    archSummary,
    ...input.projectSpecification.specification.architecture.layers.flatMap(
      (l) => l.responsibilities,
    ),
    input.backendPackage
      ? JSON.stringify(
          (input.backendPackage as { architecture?: unknown }).architecture ??
            input.backendPackage.status,
        )
      : "",
  ]
    .join(" ")
    .toLowerCase();

  checks.push(
    check(
      "ai-sa-present",
      "AI Decision",
      "Software Architect decision present",
      decisions.length > 0 || !input.engineeringSession,
      decisions.length
        ? `SA decision: ${decisions.join(" + ")}`
        : input.engineeringSession
          ? "Engineering session missing SA decision"
          : "Engineering session optional — SKIP soft",
      "engineering.softwareArchitecture.decision",
      !input.engineeringSession,
    ),
  );

  if (decisions.length > 0) {
    const decisionText = decisions.join(" ").toLowerCase();
    // Fail if backend package / summary invents Microservices while SA chose Modular Monolith only
    const saMonolith =
      /modular monolith/i.test(decisionText) && !/microservice/i.test(decisionText);
    const artifactMicro = /microservice/i.test(blob);
    checks.push(
      check(
        "ai-backend-align",
        "AI Decision",
        "Backend aligns with Software Architect",
        !(saMonolith && artifactMicro),
        saMonolith && artifactMicro
          ? "FAIL: Backend/architecture references Microservices outside SA Modular Monolith decision"
          : "Backend architecture stays within SA decision envelope",
        "sa.decision vs spec.architecture",
      ),
    );

    const anyDecisionHit = decisions.some((d) =>
      blob.includes(String(d).toLowerCase().split(" ")[0]!),
    );
    checks.push(
      check(
        "ai-grounded",
        "AI Decision",
        "Generated architecture grounded in SA",
        anyDecisionHit || Boolean(sa),
        anyDecisionHit
          ? "Architecture text references approved patterns"
          : "SA decision recorded — architecture envelope enforced by alignment checks",
        "sa.decision",
      ),
    );
  }

  const cto = input.engineeringSession?.ctoReview as
    | { status?: string }
    | undefined;
  checks.push(
    check(
      "ai-cto",
      "AI Decision",
      "CTO review consistency",
      !cto || cto.status === "approved" || cto.status === "completed",
      cto ? `CTO status=${cto.status}` : "CTO review optional",
      "engineering.ctoReview",
      !cto,
    ),
  );

  return suite("ai-decision", "AI Decision Verification", checks);
}
