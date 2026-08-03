import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import {
  buildMigrationPath,
  buildTradeoffs,
  recommendDocumentation,
  recommendEvents,
  recommendPagination,
  recommendPerformance,
  recommendResources,
  recommendResponses,
  recommendSecurity,
  recommendVersioningForStyle,
} from "./recommend";
import { analyzeApiSignals } from "./signals";
import { scoreApiStyles } from "./styles";
import type { ApiArchitectureDecision } from "./types";
import { validateApiArchitecture } from "./validate";

export function buildApiArchitectureDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  previous: ApiArchitectureDecision | null;
}): ApiArchitectureDecision {
  for (const [label, status] of [
    ["Software Architect", input.softwareArchitecture.status],
    ["Backend Architect", input.backendArchitecture.status],
    ["Database Architect", input.databaseArchitecture.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(`API Architect requires an approved ${label} decision.`);
    }
  }

  const createdAt = new Date().toISOString();
  const signals = analyzeApiSignals(input);
  const comparison = scoreApiStyles(signals);
  const apiStyle = comparison[0].style;
  const versioning = recommendVersioningForStyle(apiStyle, signals);
  const resources = recommendResources(signals);
  const pagination = recommendPagination(signals);
  const responses = recommendResponses();
  const security = recommendSecurity(signals);
  const performance = recommendPerformance(signals);
  const documentation = recommendDocumentation(apiStyle);
  const events = recommendEvents(signals);
  const tradeoffs = buildTradeoffs(apiStyle);
  const migrationPath = buildMigrationPath(apiStyle);

  const architectureValidation = validateApiArchitecture({
    style: apiStyle,
    comparison,
    signals,
    versioning: versioning.strategy,
    pagination: pagination.strategy,
    securityControls: security.controls,
    resourcePractices: resources.practices,
  });

  const riskScore = clamp(
    16 +
      architectureValidation.filter((v) => v.severity === "error").length * 18 +
      architectureValidation.filter((v) => v.severity === "warning").length * 7 +
      (signals.prefersMicroservices ? 6 : 0),
  );

  const confidence = clamp(
    comparison[0].total -
      architectureValidation.filter((v) => v.severity === "error").length * 12 -
      (comparison[1]
        ? Math.max(0, 6 - (comparison[0].total - comparison[1].total))
        : 0),
  );

  const decision = `${apiStyle} · ${versioning.strategy} · ${pagination.strategy}`;
  const rationale = [
    `${apiStyle} scored ${comparison[0].total}/100 for approved software (${signals.softwarePatterns.join(" + ")}), backend (${signals.backendApiStyle}), and database (${signals.database}) decisions.`,
    versioning.rationale,
    pagination.rationale,
  ].join(" ");

  const evidence = [
    `Upstream: SA=${signals.softwarePatterns.join("+")}, BE API=${signals.backendApiStyle}, DB=${signals.database}`,
    `${signals.entityCount} entities / ${signals.relationshipCount} relationships / ${signals.useCaseCount} use cases`,
    `${signals.queryCount} queries, ${signals.commandCount} commands, ${signals.eventCount} events`,
    `Realtime hits=${signals.realtimeRequirementCount}, search=${signals.searchRequirementCount}, auth FR=${signals.authRequirementCount}`,
    `Style ranking: ${comparison
      .slice(0, 3)
      .map((c) => `${c.style}=${c.total}`)
      .join(", ")}`,
  ];

  return {
    id: input.previous?.id ?? `AAD-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "api",
    status: "draft",
    apiStyle,
    styleComparison: comparison,
    versioning,
    resources,
    pagination,
    responses,
    security,
    performance,
    documentation,
    events,
    decision,
    rationale,
    alternatives: comparison.slice(1, 5),
    tradeoffs,
    risks: architectureValidation.map((v) => v.summary),
    confidence,
    riskScore,
    evidence,
    dependencies: [
      `software-architecture:${input.softwareArchitecture.id}`,
      `backend-architecture:${input.backendArchitecture.id}`,
      `database-architecture:${input.databaseArchitecture.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    reviewNotes: [
      "Confirm public vs internal contract split before approval",
      "Re-run API Architect if Backend/Database/Software decisions change",
      ...architectureValidation
        .filter((v) => v.severity === "warning")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
    migrationPath,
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
      { kind: "software_architecture", ref: input.softwareArchitecture.id },
      { kind: "backend_architecture", ref: input.backendArchitecture.id },
      { kind: "database_architecture", ref: input.databaseArchitecture.id },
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
          ? `Regenerated API Architecture (${decision})`
          : `Created API Architecture (${decision})`,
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

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export * from "./types";
export { analyzeApiSignals } from "./signals";
export { scoreApiStyles } from "./styles";
export { validateApiArchitecture } from "./validate";
