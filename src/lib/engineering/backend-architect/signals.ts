import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { BackendSignals } from "./types";

export function analyzeBackendSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
}): BackendSignals {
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
    boundedContextCount: (dm.boundedContexts ?? []).length,
    useCaseCount: useCases.length,
    eventCount: (dm.events ?? []).length,
    commandCount: (dm.commands ?? []).length,
    queryCount: (dm.queries ?? []).length,
    businessRuleCount: (dm.businessRules ?? []).length,
    nfrSecurityCount: nfrs.filter((n) =>
      /secur|auth|privacy|compliance/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    nfrPerformanceCount: nfrs.filter((n) =>
      /perform|latency|throughput/i.test(
        `${n.category} ${n.title} ${n.description}`,
      ),
    ).length,
    nfrScalabilityCount: nfrs.filter((n) =>
      /scalab/i.test(`${n.category} ${n.title} ${n.description}`),
    ).length,
    authRequirementCount: functional.filter((f) =>
      /auth|login|register|permission|role|oauth|jwt|session/i.test(
        `${f.title} ${f.description}`,
      ),
    ).length,
    fileRequirementCount: [
      ...functional,
      ...useCases,
    ].filter((x) =>
      /file|upload|download|attachment|storage|image|document/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    realtimeRequirementCount: [
      ...functional,
      ...useCases,
    ].filter((x) =>
      /realtime|real-time|live|websocket|notif|stream|presence/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    aiRequirementCount: [
      ...functional,
      ...useCases,
    ].filter((x) =>
      /\bai\b|llm|assistant|generat|embedding|inference|prompt/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    backgroundJobHint:
      /queue|job|worker|cron|batch|async|email|invoice|billing/i.test(corpus),
    multiTenantHint:
      /tenant|organization|workspace|multi.?tenant|org role/i.test(corpus),
    softwarePatterns: [...patterns],
    prefersMicroservices: patterns.includes("Microservices"),
    prefersCqrs: patterns.includes("CQRS"),
    prefersEventDriven:
      patterns.includes("Event Driven") || patterns.includes("Event Sourcing"),
    prefersDddStyle:
      patterns.includes("Hexagonal") ||
      patterns.includes("Clean Architecture") ||
      patterns.includes("Modular Monolith"),
    relatedRequirements: functional.map((f) => f.id),
    relatedUseCases: useCases.map((u) => u.id),
    relatedContexts: (dm.boundedContexts ?? []).map((c) => c.name),
  };
}
