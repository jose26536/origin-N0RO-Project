import type { ArchitecturePattern, DomainSignals, SoftwareArchitectureValidationIssue } from "./types";

const INCOMPATIBLE: Array<[ArchitecturePattern, ArchitecturePattern]> = [
  ["Modular Monolith", "Microservices"],
];

export function validateSoftwareArchitecture(input: {
  patterns: ArchitecturePattern[];
  signals: DomainSignals;
  domainCircularRefs?: string[];
}): SoftwareArchitectureValidationIssue[] {
  const issues: SoftwareArchitectureValidationIssue[] = [];
  let i = 1;
  const push = (
    type: SoftwareArchitectureValidationIssue["type"],
    severity: SoftwareArchitectureValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `SAV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  for (const [a, b] of INCOMPATIBLE) {
    if (input.patterns.includes(a) && input.patterns.includes(b)) {
      push(
        "architecture_conflict",
        "error",
        `Incompatible primary styles combined: ${a} and ${b}`,
        [a, b],
      );
    }
  }

  if (input.signals.boundedContextCount >= 8) {
    push(
      "too_many_bounded_contexts",
      "warning",
      `${input.signals.boundedContextCount} bounded contexts may indicate fragmented modeling`,
      input.signals.contextNames,
    );
  }

  if (
    input.patterns.includes("Microservices") &&
    input.signals.boundedContextCount <= 2 &&
    input.signals.entityCount <= 8
  ) {
    push(
      "over_engineering",
      "error",
      "Microservices recommended for a small domain — likely over-engineering",
      input.patterns,
    );
  }

  if (
    input.patterns.includes("Event Sourcing") &&
    input.signals.eventCount < 3
  ) {
    push(
      "over_engineering",
      "warning",
      "Event Sourcing with few domain events is usually premature",
      ["Event Sourcing"],
    );
  }

  if (
    input.patterns.includes("Modular Monolith") &&
    input.signals.boundedContextCount >= 7 &&
    input.signals.nfrScalabilityCount >= 2
  ) {
    push(
      "under_engineering",
      "warning",
      "Large context set plus scalability NFRs may outgrow a pure monolith",
      input.signals.contextNames,
    );
  }

  if (
    !input.patterns.includes("Microservices") &&
    !input.patterns.includes("Modular Monolith") &&
    input.signals.entityCount >= 15
  ) {
    push(
      "under_engineering",
      "warning",
      "No deployment topology pattern selected for a sizable domain",
      input.patterns,
    );
  }

  if ((input.domainCircularRefs ?? []).length > 0) {
    push(
      "circular_dependency",
      "error",
      "Domain relationship cycles detected upstream",
      input.domainCircularRefs,
    );
  }

  if (
    input.signals.moduleCount === 0 &&
    input.signals.boundedContextCount > 0
  ) {
    push(
      "missing_modules",
      "warning",
      "Bounded contexts exist but Domain Model modules are empty",
      input.signals.contextNames,
    );
  }

  if (
    input.patterns.includes("Microservices") &&
    input.signals.boundedContextCount >= 6
  ) {
    push(
      "service_explosion",
      "warning",
      "High context count with microservices risks service explosion — extract selectively",
      input.signals.contextNames,
    );
  }

  if (
    input.patterns.includes("Modular Monolith") &&
    input.signals.relationshipCount >= 20
  ) {
    push(
      "monolith_risk",
      "warning",
      "Dense relationship graph increases monolith coupling risk — enforce module boundaries",
      [],
    );
  }

  if (
    input.patterns.includes("Microservices") &&
    input.signals.eventCount < input.signals.boundedContextCount
  ) {
    push(
      "microservice_risk",
      "warning",
      "Fewer domain events than contexts — synchronous coupling risk across services",
      [],
    );
  }

  return issues;
}
