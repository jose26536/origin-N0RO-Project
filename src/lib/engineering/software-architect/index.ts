import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import { analyzeDomainSignals } from "./analyze";
import {
  buildFutureEvolution,
  buildMigrationPath,
  buildTradeoffs,
  computeScores,
  scoreCandidates,
} from "./recommend";
import type { SoftwareArchitectureDecision } from "./types";
import { validateSoftwareArchitecture } from "./validate";

export function buildSoftwareArchitectureDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  previous: SoftwareArchitectureDecision | null;
}): SoftwareArchitectureDecision {
  const createdAt = new Date().toISOString();
  const signals = analyzeDomainSignals(input);
  const options = scoreCandidates(signals);
  const best = options[0];
  const patterns = best?.patterns ?? ["Modular Monolith", "Hexagonal"];
  const confidence = best?.score ?? 60;
  const scores = computeScores(patterns, signals, confidence);

  const circular = (input.domainModel.validation ?? [])
    .filter((v) => v.type === "circular_dependency")
    .flatMap((v) => v.entityIds);

  const validation = validateSoftwareArchitecture({
    patterns,
    signals,
    domainCircularRefs: circular,
  });

  const evidence = [
    `${signals.boundedContextCount} bounded context(s): ${signals.contextNames.join(", ") || "none"}`,
    `${signals.entityCount} entities / ${signals.aggregateCount} aggregates`,
    `${signals.useCaseCount} use cases, ${signals.businessRuleCount} business rules`,
    `${signals.eventCount} events, ${signals.commandCount} commands, ${signals.queryCount} queries`,
    `${signals.nfrScalabilityCount} scalability NFR(s), ${signals.nfrPerformanceCount} performance NFR(s)`,
    `Domain coverage ${signals.coveragePercent}%`,
  ];

  const pros: string[] = [];
  const cons: string[] = [];
  for (const p of patterns) {
    switch (p) {
      case "Modular Monolith":
        pros.push("Preserves transactional coherence across related aggregates");
        cons.push("Requires strict modular discipline to stay evolvable");
        break;
      case "Microservices":
        pros.push("Allows independent scale and release per bounded context");
        cons.push("Adds distributed system and consistency complexity");
        break;
      case "Event Driven":
        pros.push("Aligns integration with discovered domain events");
        cons.push("Cross-context flows become eventually consistent");
        break;
      case "Hexagonal":
        pros.push("Protects domain model from delivery mechanism churn");
        cons.push("Introduces adapter boundaries that must be maintained");
        break;
      case "Clean Architecture":
        pros.push("Enforces inward dependency rule around domain use cases");
        cons.push("Layer ceremony can slow trivial changes");
        break;
      case "CQRS":
        pros.push("Fits domains with distinct command and query shapes");
        cons.push("Dual models increase design and sync cost");
        break;
      case "Event Sourcing":
        pros.push("Makes aggregate history first-class and rebuildable");
        cons.push("Highest modeling and operational overhead");
        break;
    }
  }

  const rationale = [
    `Recommended ${patterns.join(" + ")} from Domain Model v${input.domainModel.version}.`,
    best?.summary ?? "",
    `Signals emphasize ${signals.boundedContextCount} contexts and ${signals.entityCount} structural entities with ${signals.eventCount} domain events.`,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    id: input.previous?.id ?? `SAD-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "software",
    status: "draft",
    decision: patterns,
    rationale,
    optionsConsidered: options.slice(0, 5),
    pros: unique(pros),
    cons: unique(cons),
    confidence: scores.confidence,
    evidence,
    groundedDomainObjects: [
      ...signals.entityIds.slice(0, 40),
      ...signals.contextNames.map((n) => `context:${n}`),
    ],
    relatedRequirements: signals.requirementIds.slice(0, 80),
    relatedUseCases: signals.useCaseIds.slice(0, 80),
    relatedContexts: signals.contextNames,
    scores,
    migrationPath: buildMigrationPath(patterns),
    futureEvolution: buildFutureEvolution(patterns, signals),
    tradeoffs: buildTradeoffs(patterns),
    signals,
    validation,
    sources: [
      {
        kind: "domain_model",
        ref: `${input.domainModel.id}@v${input.domainModel.version}`,
      },
      {
        kind: "session",
        ref: input.sessionId,
      },
      ...signals.requirementIds.slice(0, 20).map((id) => ({
        kind: "requirement" as const,
        ref: id,
      })),
      ...signals.useCaseIds.slice(0, 20).map((id) => ({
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
          ? `Regenerated Software Architecture Decision (${patterns.join(" + ")})`
          : `Created Software Architecture Decision (${patterns.join(" + ")})`,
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

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

export * from "./types";
export { analyzeDomainSignals } from "./analyze";
export {
  scoreCandidates,
  computeScores,
  buildTradeoffs,
  buildMigrationPath,
  buildFutureEvolution,
} from "./recommend";
export { validateSoftwareArchitecture } from "./validate";
