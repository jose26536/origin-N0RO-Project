import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import { scoreFrameworks } from "./frameworks";
import {
  buildMigrationPath,
  buildProsCons,
  recommendAi,
  recommendApi,
  recommendAuth,
  recommendAuthz,
  recommendJobs,
  recommendRealtime,
  recommendSecurity,
  recommendStorage,
  recommendValidation,
} from "./recommend";
import { analyzeBackendSignals } from "./signals";
import type { BackendArchitectureDecision } from "./types";
import { validateBackendArchitecture } from "./validate";

export function buildBackendArchitectureDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  previous: BackendArchitectureDecision | null;
}): BackendArchitectureDecision {
  if (input.softwareArchitecture.status !== "approved") {
    throw new Error(
      "Backend Architect requires an approved Software Architect decision.",
    );
  }

  const createdAt = new Date().toISOString();
  const signals = analyzeBackendSignals(input);
  const comparison = scoreFrameworks(signals);
  const winner = comparison[0];
  const framework = winner.framework;

  const api = recommendApi(signals);
  const authentication = recommendAuth(signals);
  const authorization = recommendAuthz(signals);
  const validation = recommendValidation(signals);
  const jobs = recommendJobs(signals);
  const storage = recommendStorage(signals);
  const realtime = recommendRealtime(signals);
  const aiServices = recommendAi(signals);
  const security = recommendSecurity(signals);
  const { pros, cons } = buildProsCons(framework);

  const architectureValidation = validateBackendArchitecture({
    framework,
    comparison,
    signals,
    apiStyle: api.style,
    authStrategies: authentication.strategies,
    jobSystems: jobs.systems,
    securityControls: security.controls,
  });

  const riskScore = clamp(
    Math.round(
      20 +
        architectureValidation.filter((v) => v.severity === "error").length * 18 +
        architectureValidation.filter((v) => v.severity === "warning").length *
          8 +
        (signals.prefersMicroservices ? 10 : 0) +
        Math.max(0, 75 - winner.criteria.maintainability) * 0.4,
    ),
  );

  const confidence = clamp(
    Math.round(
      winner.total -
        architectureValidation.filter((v) => v.severity === "error").length * 10 -
        (comparison[1] ? Math.max(0, 8 - (winner.total - comparison[1].total)) : 0),
    ),
  );

  const evidence = [
    `Software Architect: ${signals.softwarePatterns.join(" + ")} (approved)`,
    `${signals.boundedContextCount} contexts, ${signals.entityCount} entities, ${signals.useCaseCount} use cases`,
    `${signals.eventCount} events / ${signals.commandCount} commands / ${signals.queryCount} queries`,
    `NFR security=${signals.nfrSecurityCount}, performance=${signals.nfrPerformanceCount}, scalability=${signals.nfrScalabilityCount}`,
    `Auth FR hits=${signals.authRequirementCount}, files=${signals.fileRequirementCount}, realtime=${signals.realtimeRequirementCount}, AI=${signals.aiRequirementCount}`,
    `Framework ranking: ${comparison
      .slice(0, 3)
      .map((c) => `${c.framework}=${c.total}`)
      .join(", ")}`,
  ];

  const decision = [
    framework,
    api.style,
    authentication.primary,
    authorization.models[0],
  ].join(" · ");

  const rationale = [
    `${framework} scored ${winner.total}/100 under weighted criteria for the approved software architecture (${signals.softwarePatterns.join(" + ")}).`,
    api.rationale,
    authentication.rationale,
  ].join(" ");

  const blockingIssues = architectureValidation
    .filter((v) => v.severity === "error")
    .map((v) => v.summary);

  const reviewNotes = [
    "Confirm hiring/community fit for the selected runtime with the delivery team",
    "Re-run Backend Architect if Software Architect decision changes",
    ...architectureValidation
      .filter((v) => v.severity === "warning")
      .slice(0, 3)
      .map((v) => v.summary),
  ];

  return {
    id: input.previous?.id ?? `BAD-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "backend",
    status: "draft",
    framework,
    frameworkComparison: comparison,
    api,
    authentication,
    authorization,
    validation,
    jobs,
    storage,
    realtime,
    aiServices,
    security,
    decision,
    rationale,
    alternatives: comparison.slice(1, 5),
    pros,
    cons,
    riskScore,
    confidence,
    migrationPath: buildMigrationPath(framework, signals),
    evidence,
    dependencies: [
      `software-architecture:${input.softwareArchitecture.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    blockingIssues,
    reviewNotes,
    groundedDomainObjects: [
      ...(input.domainModel.entities ?? []).slice(0, 40).map((e) => e.id),
      ...signals.relatedContexts.map((c) => `context:${c}`),
    ],
    relatedRequirements: signals.relatedRequirements.slice(0, 80),
    relatedUseCases: signals.relatedUseCases.slice(0, 80),
    relatedContexts: signals.relatedContexts,
    signals,
    architectureValidation,
    sources: [
      {
        kind: "software_architecture",
        ref: `${input.softwareArchitecture.id}@${input.softwareArchitecture.decision.join("+")}`,
      },
      {
        kind: "domain_model",
        ref: `${input.domainModel.id}@v${input.domainModel.version}`,
      },
      {
        kind: "session",
        ref: input.sessionId,
      },
      ...signals.relatedRequirements.slice(0, 15).map((id) => ({
        kind: "requirement" as const,
        ref: id,
      })),
      ...signals.relatedUseCases.slice(0, 15).map((id) => ({
        kind: "use_case" as const,
        ref: id,
      })),
    ],
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated Backend Architecture (${decision})`
          : `Created Backend Architecture (${decision})`,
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

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}

export * from "./types";
export { analyzeBackendSignals } from "./signals";
export { scoreFrameworks } from "./frameworks";
export { validateBackendArchitecture } from "./validate";
