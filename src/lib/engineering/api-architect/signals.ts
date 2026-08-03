import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { ApiSignals } from "./types";

export function analyzeApiSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
}): ApiSignals {
  const dm = input.domainModel;
  const functional = input.requirements.functional ?? [];
  const useCases = input.useCases.useCases ?? [];
  const corpus = [
    ...functional.map((f) => `${f.title} ${f.description}`),
    ...useCases.map((u) => `${u.name} ${u.description}`),
  ].join(" ");
  const patterns = input.softwareArchitecture.decision ?? [];

  return {
    entityCount: (dm.entities ?? []).filter(
      (e) => e.kind === "entity" || e.kind === "aggregate_root",
    ).length,
    relationshipCount: (dm.relationships ?? []).length,
    useCaseCount: useCases.length,
    queryCount: (dm.queries ?? []).length,
    commandCount: (dm.commands ?? []).length,
    eventCount: (dm.events ?? []).length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    searchRequirementCount: [...functional, ...useCases].filter((x) =>
      /search|filter|lookup|find/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    realtimeRequirementCount: [...functional, ...useCases].filter((x) =>
      /realtime|real-time|live|websocket|stream|presence|notif/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    authRequirementCount: functional.filter((f) =>
      /auth|login|oauth|jwt|api key|permission/i.test(
        `${f.title} ${f.description}`,
      ),
    ).length,
    bulkHint: /bulk|batch|import|export many/i.test(corpus),
    listHeavyHint: /list|dashboard|catalog|inbox|feed|paginat/i.test(corpus),
    webhookHint: /webhook|callback|outbound event|notify partner/i.test(corpus),
    prefersMicroservices: patterns.includes("Microservices"),
    prefersCqrs: patterns.includes("CQRS"),
    prefersEventDriven:
      patterns.includes("Event Driven") || patterns.includes("Event Sourcing"),
    backendApiStyle: input.backendArchitecture.api.style,
    backendAuthStrategies: [
      ...input.backendArchitecture.authentication.strategies,
    ],
    backendRealtime: input.backendArchitecture.realtime.primary,
    database: input.databaseArchitecture.database,
    relatedRequirements: functional.map((f) => f.id),
    relatedUseCases: useCases.map((u) => u.id),
    relatedContexts: (dm.boundedContexts ?? []).map((c) => c.name),
    softwarePatterns: [...patterns],
  };
}
