import { detectCircularDependencies } from "../graph";
import { buildDefaultRegistry } from "../registry";
import type { ArchitectBundle } from "./cross-validate";
import type {
  ConflictMatrixCell,
  CrossValidationPair,
  GovernanceRecommendation,
} from "./types";

export function buildConflictMatrix(input: {
  bundle: ArchitectBundle;
  crossValidation: CrossValidationPair[];
}): ConflictMatrixCell[] {
  const cells: ConflictMatrixCell[] = [];
  let i = 1;
  const push = (
    type: ConflictMatrixCell["type"],
    severity: ConflictMatrixCell["severity"],
    architects: ConflictMatrixCell["architects"],
    summary: string,
    refs: string[] = [],
  ) => {
    cells.push({
      id: `CM-${String(i).padStart(3, "0")}`,
      type,
      severity,
      architects,
      summary,
      refs,
    });
    i += 1;
  };

  for (const xv of input.crossValidation) {
    if (xv.status === "aligned") continue;
    const type =
      xv.from === "software" || xv.to === "software"
        ? "architecture"
        : xv.from === "backend" || xv.to === "backend"
          ? "framework"
          : xv.from === "database" || xv.to === "database"
            ? "database"
            : xv.from === "api" || xv.to === "api"
              ? "api"
              : xv.from === "security" || xv.to === "security"
                ? "security"
                : xv.from === "scalability" || xv.to === "scalability"
                  ? "scaling"
                  : "performance";
    push(
      type,
      xv.status === "conflict" ? "high" : "medium",
      [xv.from, xv.to],
      xv.summary,
      xv.refs,
    );
  }

  const { bundle } = input;
  if (bundle.performance.cost.monthlyTotal >= 500) {
    push(
      "cost",
      "medium",
      ["performance", "scalability"],
      `Projected monthly envelope ~$${bundle.performance.cost.monthlyTotal} warrants cost governance review`,
      [`$${bundle.performance.cost.monthlyTotal}`],
    );
  }

  for (const cycle of detectCircularDependencies(buildDefaultRegistry())) {
    const lanes = cycle.filter((c) =>
      [
        "software",
        "backend",
        "database",
        "api",
        "security",
        "performance",
        "scalability",
      ].includes(c),
    ) as ConflictMatrixCell["architects"];
    if (lanes.length === 0) continue;
    push(
      "circular_dependency",
      "critical",
      lanes,
      `Circular architect dependency: ${cycle.join(" → ")}`,
      cycle,
    );
  }

  const specialistErrors: Array<{ summary: string; refs: string[] }> = [
    ...bundle.software.validation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs ?? [] })),
    ...bundle.backend.architectureValidation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs })),
    ...bundle.database.architectureValidation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs })),
    ...bundle.api.architectureValidation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs })),
    ...bundle.security.architectureValidation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs })),
    ...bundle.performance.architectureValidation
      .filter((v) => v.severity === "error")
      .map((v) => ({ summary: v.summary, refs: v.refs })),
  ];
  for (const v of specialistErrors.slice(0, 12)) {
    push("invalid_assumption", "high", ["software"], v.summary, v.refs);
  }

  return cells;
}

export function buildGovernanceRecommendations(input: {
  crossValidation: CrossValidationPair[];
  conflictMatrix: ConflictMatrixCell[];
  missingApprovals: string[];
}): GovernanceRecommendation[] {
  const recs: GovernanceRecommendation[] = [];
  let i = 1;
  const push = (
    action: string,
    target: GovernanceRecommendation["target"],
    summary: string,
  ) => {
    recs.push({
      id: `GR-${String(i).padStart(3, "0")}`,
      action,
      target,
      summary,
    });
    i += 1;
  };

  for (const m of input.missingApprovals) {
    push("Re-run / approve missing specialist", "session", m);
  }

  for (const xv of input.crossValidation.filter((x) => x.status !== "aligned")) {
    if (xv.to === "database" || xv.from === "database") {
      push("Re-run Database Architect", "database", xv.summary);
    } else if (xv.to === "security" || xv.from === "security") {
      push("Security review required", "security", xv.summary);
    } else if (xv.to === "api" || xv.from === "api") {
      push("Backend decision conflicts with API", "api", xv.summary);
    } else if (xv.to === "performance" || xv.from === "performance") {
      push("Performance assumptions invalid", "performance", xv.summary);
    } else if (xv.to === "scalability" || xv.from === "scalability") {
      push("Scaling strategy incomplete", "scalability", xv.summary);
    } else if (xv.to === "backend" || xv.from === "backend") {
      push("Re-run Backend Architect", "backend", xv.summary);
    } else {
      push("Re-run Software Architect", "software", xv.summary);
    }
  }

  if (
    input.conflictMatrix.some((c) => c.type === "database") &&
    !recs.some((r) => r.target === "database")
  ) {
    push(
      "Database strategy incomplete",
      "database",
      "Database-related conflicts remain in the conflict matrix",
    );
  }

  if (recs.length === 0) {
    push(
      "Proceed to governance approval",
      "session",
      "No cross-architect conflicts requiring specialist rework",
    );
  }

  return recs.slice(0, 20);
}
