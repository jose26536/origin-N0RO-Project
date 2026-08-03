import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type {
  PerformanceArchitectureDecision,
  ScalabilityArchitectureDecision,
} from "../performance-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import {
  buildConflictMatrix,
  buildGovernanceRecommendations,
} from "./conflicts";
import {
  buildCrossValidation,
  type ArchitectBundle,
} from "./cross-validate";
import { buildDependencyReport, decideGovernance } from "./dependencies";
import {
  computeConfidence,
  computeReadiness,
  computeRiskAnalysis,
} from "./scores";
import type { CtoReviewDecision, GovernanceVerdict } from "./types";

export function buildCtoReviewDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  apiArchitecture: ApiArchitectureDecision;
  securityArchitecture: SecurityArchitectureDecision;
  performanceArchitecture: PerformanceArchitectureDecision;
  scalabilityArchitecture: ScalabilityArchitectureDecision;
  previous: CtoReviewDecision | null;
}): CtoReviewDecision {
  for (const [label, status] of [
    ["Software Architect", input.softwareArchitecture.status],
    ["Backend Architect", input.backendArchitecture.status],
    ["Database Architect", input.databaseArchitecture.status],
    ["API Architect", input.apiArchitecture.status],
    ["Security Architect", input.securityArchitecture.status],
    ["Performance Architect", input.performanceArchitecture.status],
    ["Scalability Architect", input.scalabilityArchitecture.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(
        `CTO Review Board requires an approved ${label} decision.`,
      );
    }
  }

  const createdAt = new Date().toISOString();
  const bundle: ArchitectBundle = {
    software: input.softwareArchitecture,
    backend: input.backendArchitecture,
    database: input.databaseArchitecture,
    api: input.apiArchitecture,
    security: input.securityArchitecture,
    performance: input.performanceArchitecture,
    scalability: input.scalabilityArchitecture,
  };

  const crossValidation = buildCrossValidation(bundle);
  const conflictMatrix = buildConflictMatrix({ bundle, crossValidation });
  const dependencyReport = buildDependencyReport(bundle);
  const riskAnalysis = computeRiskAnalysis(bundle, conflictMatrix);
  const confidence = computeConfidence(bundle, crossValidation);
  const conflictErrors = conflictMatrix.filter(
    (c) => c.severity === "high" || c.severity === "critical",
  ).length;
  const conflictWarnings = conflictMatrix.filter(
    (c) => c.severity === "medium" || c.severity === "low",
  ).length;
  const readiness = computeReadiness({
    confidence,
    risk: riskAnalysis,
    conflictErrors,
    missingApprovals: dependencyReport.missingApprovals.length,
    bundle,
  });
  const governance = decideGovernance({
    conflictCount: conflictMatrix.length,
    conflictErrors,
    conflictWarnings,
    missingApprovals: dependencyReport.missingApprovals.length,
    consistency: confidence.consistency,
    readiness: readiness.readiness,
    riskOverall: riskAnalysis.overall,
  });
  const recommendations = buildGovernanceRecommendations({
    crossValidation,
    conflictMatrix,
    missingApprovals: dependencyReport.missingApprovals,
  });

  const blockingIssues = [
    ...dependencyReport.unresolvedBlockers,
    ...conflictMatrix
      .filter((c) => c.severity === "high" || c.severity === "critical")
      .map((c) => c.summary),
  ].slice(0, 30);

  const decision = `CTO ${governanceLabel(governance)} · confidence ${confidence.overall} · readiness ${readiness.readiness}`;
  const rationale = [
    `Cross-validation checked ${crossValidation.length} architect pairs (${crossValidation.filter((x) => x.status === "aligned").length} aligned).`,
    `Conflict matrix has ${conflictMatrix.length} cell(s); consistency ${confidence.consistency}.`,
    `Governance verdict: ${governance} based on readiness ${readiness.readiness} and risk ${riskAnalysis.overall}.`,
  ].join(" ");

  const evidence = [
    `Packages: DM ${input.domainModel.id}@v${input.domainModel.version}, REQ ${input.requirements.id}@v${input.requirements.version}, UC ${input.useCases.id}@v${input.useCases.version}`,
    `Lanes: SA=${bundle.software.decision.join("+")}, BE=${bundle.backend.framework}, DB=${bundle.database.database}, API=${bundle.api.apiStyle}`,
    `SEC=${bundle.security.authentication.strategy}, PERF RPS=${bundle.performance.capacity.requestsPerSecond}, SCALE=${bundle.scalability.scaling.primary}`,
    `Scores: confidence=${confidence.overall}, consistency=${confidence.consistency}, readiness=${readiness.readiness}, prod=${readiness.productionReadiness}, enterprise=${readiness.enterpriseReadiness}`,
    `Risk overall=${riskAnalysis.overall}; conflicts=${conflictMatrix.length}; blockers=${blockingIssues.length}`,
  ];

  return {
    id: input.previous?.id ?? `CTO-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "cto",
    status: "draft",
    governance,
    decision,
    rationale,
    crossValidation,
    conflictMatrix,
    dependencyReport,
    riskAnalysis,
    confidence,
    readiness,
    recommendations,
    blockingIssues,
    reviewNotes: [
      "CTO Review Board validates consistency only — it does not choose technology",
      "Downstream consumers must use this approved Engineering Decision Set",
      ...recommendations.slice(0, 4).map((r) => r.summary),
    ],
    evidence,
    dependencies: [
      `software-architecture:${input.softwareArchitecture.id}`,
      `backend-architecture:${input.backendArchitecture.id}`,
      `database-architecture:${input.databaseArchitecture.id}`,
      `api-architecture:${input.apiArchitecture.id}`,
      `security-architecture:${input.securityArchitecture.id}`,
      `performance-architecture:${input.performanceArchitecture.id}`,
      `scalability-architecture:${input.scalabilityArchitecture.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    alternatives: [
      "Defer governance until specialists rework conflicts",
      "Approve with explicit residual-risk acceptance",
      "Block Product Generator until readiness ≥ 65",
    ],
    tradeoffs: [
      {
        topic: "Governance strictness",
        benefit: "Prevents inconsistent stacks reaching Product Generator",
        cost: "May require specialist rework cycles before approval",
      },
    ],
    risks: [
      ...blockingIssues,
      ...conflictMatrix.map((c) => c.summary),
    ].slice(0, 40),
    riskScore: riskAnalysis.overall,
    confidenceScore: confidence.overall,
    groundedDomainObjects: [
      ...(input.domainModel.entities ?? []).slice(0, 40).map((e) => e.id),
      ...(input.domainModel.boundedContexts ?? []).map(
        (c) => `context:${c.name}`,
      ),
    ],
    relatedRequirements: (input.requirements.functional ?? [])
      .map((f) => f.id)
      .slice(0, 80),
    relatedUseCases: (input.useCases.useCases ?? [])
      .map((u) => u.id)
      .slice(0, 80),
    relatedContexts: (input.domainModel.boundedContexts ?? []).map((c) => c.name),
    sources: [
      { kind: "software_architecture", ref: input.softwareArchitecture.id },
      { kind: "backend_architecture", ref: input.backendArchitecture.id },
      { kind: "database_architecture", ref: input.databaseArchitecture.id },
      { kind: "api_architecture", ref: input.apiArchitecture.id },
      { kind: "security_architecture", ref: input.securityArchitecture.id },
      {
        kind: "performance_architecture",
        ref: input.performanceArchitecture.id,
      },
      {
        kind: "scalability_architecture",
        ref: input.scalabilityArchitecture.id,
      },
      {
        kind: "domain_model",
        ref: `${input.domainModel.id}@v${input.domainModel.version}`,
      },
      { kind: "session", ref: input.sessionId },
    ],
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated CTO Review (${decision})`
          : `Created CTO Review (${decision})`,
        createdAt,
      },
    ],
    version: input.previous ? input.previous.version + 1 : 1,
    createdAt: input.previous?.createdAt ?? createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

function governanceLabel(v: GovernanceVerdict) {
  switch (v) {
    case "approve":
      return "Approve";
    case "reject":
      return "Reject";
    case "needs_review":
      return "Needs Review";
    case "needs_rework":
      return "Needs Rework";
    case "blocked":
      return "Blocked";
  }
}

export * from "./types";
export { buildCrossValidation } from "./cross-validate";
export { buildConflictMatrix, buildGovernanceRecommendations } from "./conflicts";
export { buildDependencyReport, decideGovernance } from "./dependencies";
export {
  computeConfidence,
  computeReadiness,
  computeRiskAnalysis,
} from "./scores";
