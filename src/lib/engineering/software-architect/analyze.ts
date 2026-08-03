import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { DomainSignals } from "./types";

export function analyzeDomainSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
}): DomainSignals {
  const dm = input.domainModel;
  const entities = dm.entities ?? [];
  const nfrs = input.requirements.nonFunctional ?? [];
  const functional = input.requirements.functional ?? [];
  const useCases = input.useCases.useCases ?? [];

  return {
    entityCount: entities.filter(
      (e) => e.kind === "entity" || e.kind === "aggregate_root",
    ).length,
    aggregateCount: entities.filter((e) => e.kind === "aggregate_root").length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    useCaseCount: useCases.length,
    businessRuleCount: (dm.businessRules ?? []).length,
    eventCount: (dm.events ?? []).length,
    commandCount: (dm.commands ?? []).length,
    queryCount: (dm.queries ?? []).length,
    relationshipCount: (dm.relationships ?? []).length,
    moduleCount: (dm.modules ?? []).length,
    nfrScalabilityCount: nfrs.filter((n) =>
      /scalab/i.test(`${n.category} ${n.title} ${n.description}`),
    ).length,
    nfrPerformanceCount: nfrs.filter((n) =>
      /perform|latency|throughput/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    highPriorityFrCount: functional.filter(
      (f) => f.priority === "P0" || f.priority === "P1",
    ).length,
    coveragePercent: dm.coverage?.coveragePercent ?? 0,
    contextNames: (dm.boundedContexts ?? []).map((c) => c.name),
    entityIds: entities.map((e) => e.id),
    requirementIds: functional.map((f) => f.id),
    useCaseIds: useCases.map((u) => u.id),
  };
}
