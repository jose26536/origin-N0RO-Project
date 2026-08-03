import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { DatabaseSignals } from "./types";

export function analyzeDatabaseSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
}): DatabaseSignals {
  const dm = input.domainModel;
  const functional = input.requirements.functional ?? [];
  const nfrs = input.requirements.nonFunctional ?? [];
  const useCases = input.useCases.useCases ?? [];
  const corpus = [
    ...functional.map((f) => `${f.title} ${f.description}`),
    ...nfrs.map((n) => `${n.category} ${n.title} ${n.description}`),
    ...useCases.map((u) => `${u.name} ${u.description}`),
  ].join(" ");

  const patterns = input.softwareArchitecture.decision ?? [];

  return {
    entityCount: (dm.entities ?? []).filter(
      (e) => e.kind === "entity" || e.kind === "aggregate_root",
    ).length,
    relationshipCount: (dm.relationships ?? []).length,
    aggregateCount: (dm.entities ?? []).filter((e) => e.kind === "aggregate_root")
      .length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    useCaseCount: useCases.length,
    eventCount: (dm.events ?? []).length,
    queryCount: (dm.queries ?? []).length,
    commandCount: (dm.commands ?? []).length,
    businessRuleCount: (dm.businessRules ?? []).length,
    nfrScalabilityCount: nfrs.filter((n) =>
      /scalab/i.test(`${n.category} ${n.title}`),
    ).length,
    nfrPerformanceCount: nfrs.filter((n) =>
      /perform|latency|throughput/i.test(`${n.category} ${n.title}`),
    ).length,
    nfrAnalyticsCount: nfrs.filter((n) =>
      /analy|report|warehouse|bi\b/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    searchRequirementCount: [
      ...functional,
      ...useCases,
    ].filter((x) =>
      /search|full.?text|find|lookup|filter/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    multiTenantHint: /tenant|organization|workspace|multi.?tenant/i.test(corpus),
    geoHint: /geo|region|multi.?region|global|latency.*region/i.test(corpus),
    prefersMicroservices: patterns.includes("Microservices"),
    prefersCqrs: patterns.includes("CQRS"),
    prefersEventDriven:
      patterns.includes("Event Driven") || patterns.includes("Event Sourcing"),
    prefersEventSourcing: patterns.includes("Event Sourcing"),
    backendFramework: input.backendArchitecture.framework,
    relatedRequirements: functional.map((f) => f.id),
    relatedUseCases: useCases.map((u) => u.id),
    relatedContexts: (dm.boundedContexts ?? []).map((c) => c.name),
    softwarePatterns: [...patterns],
  };
}
