import type { ArchitectBundle } from "./cross-validate";
import type {
  ConfidenceReport,
  ConflictMatrixCell,
  CrossValidationPair,
  ReadinessReport,
  RiskAnalysis,
} from "./types";

export function computeRiskAnalysis(
  bundle: ArchitectBundle,
  conflicts: ConflictMatrixCell[],
): RiskAnalysis {
  const highConflicts = conflicts.filter(
    (c) => c.severity === "high" || c.severity === "critical",
  ).length;
  const engineeringRisk = clamp(
    average([
      bundle.software.scores.risk,
      bundle.backend.riskScore,
      bundle.database.riskScore,
      bundle.api.riskScore,
      bundle.security.riskScore,
      bundle.performance.riskScore,
      bundle.scalability.riskScore,
    ]) +
      highConflicts * 6,
  );
  const complexity = clamp(
    30 +
      bundle.software.signals.boundedContextCount * 4 +
      (bundle.software.decision.includes("Microservices") ? 25 : 8) +
      bundle.api.styleComparison.length,
  );
  const maintainability = clamp(
    100 -
      complexity * 0.35 -
      highConflicts * 5 -
      (bundle.security.riskScore > 60 ? 8 : 0),
  );
  const deliveryRisk = clamp(
    engineeringRisk * 0.5 +
      (100 - maintainability) * 0.3 +
      conflicts.length * 3,
  );
  const operationalRisk = clamp(
    average([
      bundle.performance.riskScore,
      bundle.scalability.riskScore,
      bundle.security.riskScore,
    ]),
  );
  const technicalDebt = clamp(
    20 +
      conflicts.filter((c) => c.type === "invalid_assumption").length * 10 +
      (bundle.api.pagination.strategy === "Offset" &&
      bundle.performance.signals.listHeavyHint
        ? 12
        : 0),
  );
  const vendorLockIn = clamp(
    15 +
      (/DynamoDB|CockroachDB|Temporal|Kafka/i.test(
        [
          bundle.database.database,
          bundle.scalability.queues.primary,
          bundle.backend.framework,
        ].join(" "),
      )
        ? 25
        : 8),
  );
  const futureMigrationRisk = clamp(
    20 +
      (bundle.software.decision.includes("Microservices") ? 15 : 5) +
      vendorLockIn * 0.3 +
      technicalDebt * 0.2,
  );
  const overall = clamp(
    average([
      engineeringRisk,
      deliveryRisk,
      operationalRisk,
      technicalDebt,
      futureMigrationRisk,
      100 - maintainability,
    ]),
  );

  return {
    engineeringRisk,
    deliveryRisk,
    maintainability,
    complexity,
    operationalRisk,
    technicalDebt,
    vendorLockIn,
    futureMigrationRisk,
    overall,
  };
}

export function computeConfidence(
  bundle: ArchitectBundle,
  crossValidation: CrossValidationPair[],
): ConfidenceReport {
  const perArchitect = [
    {
      architect: "software" as const,
      confidence: bundle.software.confidence,
      risk: bundle.software.scores.risk,
      status: bundle.software.status,
    },
    {
      architect: "backend" as const,
      confidence: bundle.backend.confidence,
      risk: bundle.backend.riskScore,
      status: bundle.backend.status,
    },
    {
      architect: "database" as const,
      confidence: bundle.database.confidence,
      risk: bundle.database.riskScore,
      status: bundle.database.status,
    },
    {
      architect: "api" as const,
      confidence: bundle.api.confidence,
      risk: bundle.api.riskScore,
      status: bundle.api.status,
    },
    {
      architect: "security" as const,
      confidence: bundle.security.confidence,
      risk: bundle.security.riskScore,
      status: bundle.security.status,
    },
    {
      architect: "performance" as const,
      confidence: bundle.performance.confidence,
      risk: bundle.performance.riskScore,
      status: bundle.performance.status,
    },
    {
      architect: "scalability" as const,
      confidence: bundle.scalability.confidence,
      risk: bundle.scalability.riskScore,
      status: bundle.scalability.status,
    },
  ];

  const aligned = crossValidation.filter((x) => x.status === "aligned").length;
  const consistency = clamp(
    (aligned / Math.max(1, crossValidation.length)) * 100 -
      crossValidation.filter((x) => x.status === "conflict").length * 12,
  );
  const overall = clamp(
    average(perArchitect.map((p) => p.confidence)) * 0.7 + consistency * 0.3,
  );

  return { overall, consistency, perArchitect };
}

export function computeReadiness(input: {
  confidence: ConfidenceReport;
  risk: RiskAnalysis;
  conflictErrors: number;
  missingApprovals: number;
  bundle: ArchitectBundle;
}): ReadinessReport {
  const factors: string[] = [];
  if (input.missingApprovals === 0) factors.push("All specialist lanes approved");
  else factors.push("Missing specialist approvals block readiness");
  if (input.conflictErrors === 0) factors.push("No critical cross-lane conflicts");
  else factors.push("Critical conflicts remain");
  if (input.confidence.consistency >= 80) factors.push("High consistency score");
  if (input.risk.maintainability >= 60) factors.push("Maintainability acceptable");
  if (input.bundle.security.compliance.frameworks.length > 0) {
    factors.push("Compliance frameworks present in Security decision");
  }

  const readiness = clamp(
    input.confidence.overall * 0.45 +
      input.confidence.consistency * 0.25 +
      (100 - input.risk.overall) * 0.2 +
      (input.missingApprovals === 0 ? 10 : 0) -
      input.conflictErrors * 15,
  );
  const productionReadiness = clamp(
    readiness -
      (input.risk.operationalRisk > 60 ? 12 : 0) -
      (input.bundle.performance.latency.apiMs > 100 ? 10 : 0),
  );
  const enterpriseReadiness = clamp(
    productionReadiness -
      (input.bundle.security.compliance.frameworks.length === 0 ? 15 : 0) -
      (input.risk.vendorLockIn > 50 ? 8 : 0) +
      (input.bundle.security.compliance.frameworks.includes("SOC2") ||
      input.bundle.security.compliance.frameworks.includes("ISO27001")
        ? 8
        : 0),
  );

  return {
    readiness,
    productionReadiness,
    enterpriseReadiness,
    factors,
  };
}

function average(nums: number[]) {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}
