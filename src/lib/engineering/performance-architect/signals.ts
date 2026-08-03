import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { PerformanceSignals } from "./types";

export function analyzePerformanceSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  apiArchitecture: ApiArchitectureDecision;
  securityArchitecture: SecurityArchitectureDecision;
}): PerformanceSignals {
  const dm = input.domainModel;
  const functional = input.requirements.functional ?? [];
  const nonFunctional = input.requirements.nonFunctional ?? [];
  const useCases = input.useCases.useCases ?? [];
  const corpus = [
    ...functional.map((f) => `${f.title} ${f.description}`),
    ...nonFunctional.map((n) => `${n.title} ${n.description}`),
    ...useCases.map((u) => `${u.name} ${u.description}`),
  ].join(" ");
  const patterns = input.softwareArchitecture.decision ?? [];

  return {
    entityCount: (dm.entities ?? []).filter(
      (e) => e.kind === "entity" || e.kind === "aggregate_root",
    ).length,
    relationshipCount: (dm.relationships ?? []).length,
    useCaseCount: useCases.length,
    commandCount: (dm.commands ?? []).length,
    queryCount: (dm.queries ?? []).length,
    eventCount: (dm.events ?? []).length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    nfrPerformanceCount: nonFunctional.filter((n) =>
      /performance|latency|throughput|p95|p99|response time/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    nfrScalabilityCount: nonFunctional.filter((n) =>
      /scalab|capacity|concurrent|throughput|growth|multi-region|geo/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    listHeavyHint: /list|dashboard|catalog|inbox|feed|paginat/i.test(corpus),
    realtimeHint:
      input.apiArchitecture.apiStyle.includes("WebSocket") ||
      /realtime|real-time|live|websocket|stream/i.test(corpus),
    searchHint:
      input.databaseArchitecture.search.choice !== "None" ||
      /search|filter|lookup/i.test(corpus),
    aiHint:
      /ai |llm|inference|embedding|model/i.test(corpus) ||
      /ai|llm/i.test(input.backendArchitecture.aiServices.primary),
    backgroundJobHint:
      /job|queue|worker|batch|cron|schedule/i.test(corpus) ||
      input.backendArchitecture.jobs.systems.length > 0,
    multiTenantHint: /tenant|multi-tenant|workspace isolation/i.test(corpus),
    geoHint: /multi-region|geo|global|worldwide/i.test(corpus),
    prefersMicroservices: patterns.includes("Microservices"),
    prefersCqrs: patterns.includes("CQRS"),
    prefersEventDriven:
      patterns.includes("Event Driven") || patterns.includes("Event Sourcing"),
    backendFramework: input.backendArchitecture.framework,
    backendJobs: input.backendArchitecture.jobs.primary,
    backendRealtime: input.backendArchitecture.realtime.primary,
    database: input.databaseArchitecture.database,
    cacheFromDb: input.databaseArchitecture.cache.choice,
    apiStyle: input.apiArchitecture.apiStyle,
    apiPagination: input.apiArchitecture.pagination.strategy,
    securityRiskScore: input.securityArchitecture.riskScore,
    relatedRequirements: functional.map((f) => f.id),
    relatedUseCases: useCases.map((u) => u.id),
    relatedContexts: (dm.boundedContexts ?? []).map((c) => c.name),
    softwarePatterns: [...patterns],
  };
}
