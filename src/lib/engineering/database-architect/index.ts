import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import { scoreDatabases } from "./databases";
import {
  recommendCache,
  recommendDataStrategy,
  recommendIndexes,
  recommendMigrationStrategy,
  recommendOrm,
  recommendSearch,
  recommendStorageStrategy,
} from "./recommend";
import { analyzeDatabaseSignals } from "./signals";
import type { DatabaseArchitectureDecision } from "./types";
import { validateDatabaseArchitecture } from "./validate";

export function buildDatabaseArchitectureDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  previous: DatabaseArchitectureDecision | null;
}): DatabaseArchitectureDecision {
  if (input.softwareArchitecture.status !== "approved") {
    throw new Error(
      "Database Architect requires an approved Software Architect decision.",
    );
  }
  if (input.backendArchitecture.status !== "approved") {
    throw new Error(
      "Database Architect requires an approved Backend Architect decision.",
    );
  }

  const createdAt = new Date().toISOString();
  const signals = analyzeDatabaseSignals(input);
  const comparison = scoreDatabases(signals);
  const database = comparison[0].database;
  const orm = recommendOrm(signals, database);
  const cache = recommendCache(signals);
  const search = recommendSearch(signals, database);
  const dataStrategy = recommendDataStrategy(signals);
  const indexStrategy = recommendIndexes(signals);
  const storageStrategy = recommendStorageStrategy(signals);
  const migrationStrategy = recommendMigrationStrategy(database, orm.choice);

  const architectureValidation = validateDatabaseArchitecture({
    database,
    comparison,
    signals,
    orm: orm.choice,
    indexCount: indexStrategy.indexes.length,
    cache: cache.choice,
    search: search.choice,
  });

  const riskScore = clamp(
    18 +
      architectureValidation.filter((v) => v.severity === "error").length * 18 +
      architectureValidation.filter((v) => v.severity === "warning").length * 7 +
      (signals.prefersMicroservices ? 8 : 0) +
      Math.max(0, 80 - comparison[0].criteria.operationalComplexity) * 0.25,
  );

  const confidence = clamp(
    comparison[0].total -
      architectureValidation.filter((v) => v.severity === "error").length * 12 -
      (comparison[1]
        ? Math.max(0, 6 - (comparison[0].total - comparison[1].total))
        : 0),
  );

  const decision = `${database} · ${orm.choice} · ${cache.choice} · ${search.choice}`;
  const rationale = [
    `${database} scored ${comparison[0].total}/100 for the approved software (${signals.softwarePatterns.join(" + ")}) and backend (${signals.backendFramework}) decisions.`,
    orm.rationale,
    cache.rationale,
    search.rationale,
  ].join(" ");

  const evidence = [
    `Software Architect: ${signals.softwarePatterns.join(" + ")}`,
    `Backend Architect: ${signals.backendFramework}`,
    `${signals.entityCount} entities / ${signals.relationshipCount} relationships / ${signals.aggregateCount} aggregates`,
    `${signals.queryCount} queries, ${signals.eventCount} events, search hits=${signals.searchRequirementCount}`,
    `NFR scale=${signals.nfrScalabilityCount}, perf=${signals.nfrPerformanceCount}, analytics=${signals.nfrAnalyticsCount}`,
    `DB ranking: ${comparison
      .slice(0, 3)
      .map((c) => `${c.database}=${c.total}`)
      .join(", ")}`,
  ];

  const riskAnalysis = [
    ...architectureValidation.map((v) => v.summary),
    signals.prefersEventSourcing
      ? "Event store growth requires retention/archive discipline"
      : "Monitor write amplification as indexes and read models grow",
  ];

  return {
    id: input.previous?.id ?? `DAD-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "database",
    status: "draft",
    database,
    databaseComparison: comparison,
    orm,
    cache,
    search,
    dataStrategy,
    indexStrategy,
    storageStrategy,
    migrationStrategy,
    decision,
    rationale,
    alternatives: comparison.slice(1, 5),
    riskAnalysis,
    confidence,
    riskScore,
    evidence,
    dependencies: [
      `software-architecture:${input.softwareArchitecture.id}`,
      `backend-architecture:${input.backendArchitecture.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    reviewNotes: [
      "Confirm backup/RPO targets with operations before approval",
      "Re-run Database Architect if Backend or Software decisions change",
      ...architectureValidation
        .filter((v) => v.severity === "warning")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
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
        ref: input.softwareArchitecture.id,
      },
      {
        kind: "backend_architecture",
        ref: input.backendArchitecture.id,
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
          ? `Regenerated Database Architecture (${decision})`
          : `Created Database Architecture (${decision})`,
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
export { analyzeDatabaseSignals } from "./signals";
export { scoreDatabases } from "./databases";
export { validateDatabaseArchitecture } from "./validate";
