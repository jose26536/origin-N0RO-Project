import type {
  ArchitectureAlternative,
  ArchitecturePattern,
  ArchitectureScores,
  ArchitectureTradeoff,
  DomainSignals,
} from "./types";

type Candidate = {
  patterns: ArchitecturePattern[];
  base: number;
  summary: string;
};

const CANDIDATES: Candidate[] = [
  {
    patterns: ["Modular Monolith", "Hexagonal"],
    base: 70,
    summary: "Single deployable with clear ports/adapters around domain modules",
  },
  {
    patterns: ["Modular Monolith", "Clean Architecture"],
    base: 68,
    summary: "Layered modular monolith with strict dependency direction",
  },
  {
    patterns: ["Modular Monolith", "Hexagonal", "CQRS"],
    base: 66,
    summary: "Modular monolith with separated write/read models",
  },
  {
    patterns: ["Microservices", "Event Driven"],
    base: 55,
    summary: "Independently deployable services coordinated by domain events",
  },
  {
    patterns: ["Microservices", "Event Driven", "CQRS"],
    base: 52,
    summary: "Service-per-context with event-backed read models",
  },
  {
    patterns: ["Event Driven", "CQRS", "Event Sourcing"],
    base: 48,
    summary: "Event-first domain with sourced state and query projections",
  },
  {
    patterns: ["Modular Monolith"],
    base: 62,
    summary: "Simple modular monolith without additional style constraints",
  },
  {
    patterns: ["Hexagonal"],
    base: 50,
    summary: "Ports and adapters as the primary organizing idea",
  },
];

export function scoreCandidates(signals: DomainSignals): ArchitectureAlternative[] {
  return CANDIDATES.map((c) => ({
    patterns: c.patterns,
    summary: c.summary,
    score: clamp(Math.round(c.base + adjust(c.patterns, signals))),
  }))
    .slice()
    .sort((a, b) => b.score - a.score || a.patterns.join().localeCompare(b.patterns.join()));
}

function adjust(patterns: ArchitecturePattern[], s: DomainSignals): number {
  let delta = 0;
  const microserviceHeavy = patterns.includes("Microservices");
  const monolith = patterns.includes("Modular Monolith");
  const evented =
    patterns.includes("Event Driven") || patterns.includes("Event Sourcing");
  const cqrs = patterns.includes("CQRS");
  const hexagonal =
    patterns.includes("Hexagonal") || patterns.includes("Clean Architecture");

  // Context / entity pressure
  if (s.boundedContextCount <= 3 && monolith) delta += 12;
  if (s.boundedContextCount >= 6 && microserviceHeavy) delta += 14;
  if (s.boundedContextCount >= 6 && monolith) delta -= 10;
  if (s.boundedContextCount <= 2 && microserviceHeavy) delta -= 18;

  if (s.entityCount <= 8 && monolith) delta += 6;
  if (s.entityCount >= 25 && microserviceHeavy) delta += 6;
  if (s.entityCount <= 6 && microserviceHeavy) delta -= 12;

  // Messaging / CQRS fit
  if (s.eventCount + s.commandCount >= 10 && evented) delta += 10;
  if (s.queryCount >= 4 && s.commandCount >= 4 && cqrs) delta += 8;
  if (s.eventCount <= 2 && patterns.includes("Event Sourcing")) delta -= 15;
  if (s.eventCount >= 8 && patterns.includes("Event Sourcing")) delta += 8;

  // Growth / NFR
  if (s.nfrScalabilityCount + s.nfrPerformanceCount >= 2 && microserviceHeavy) {
    delta += 8;
  }
  if (s.nfrScalabilityCount + s.nfrPerformanceCount === 0 && microserviceHeavy) {
    delta -= 8;
  }
  if (s.useCaseCount <= 6 && monolith) delta += 5;
  if (s.useCaseCount >= 20 && microserviceHeavy) delta += 5;

  // Discipline patterns help most domains
  if (hexagonal && s.aggregateCount >= 2) delta += 4;
  if (s.businessRuleCount >= 8 && hexagonal) delta += 3;

  // Coverage quality
  if (s.coveragePercent < 60) delta -= 5;
  if (s.coveragePercent >= 85) delta += 3;

  return delta;
}

export function computeScores(
  patterns: ArchitecturePattern[],
  signals: DomainSignals,
  confidenceBase: number,
): ArchitectureScores {
  const microserviceHeavy = patterns.includes("Microservices");
  const eventSourcing = patterns.includes("Event Sourcing");
  const monolith = patterns.includes("Modular Monolith");

  const complexity = clamp(
    Math.round(
      25 +
        signals.entityCount * 1.2 +
        signals.boundedContextCount * 4 +
        signals.businessRuleCount * 0.8 +
        (eventSourcing ? 15 : 0) +
        (microserviceHeavy ? 18 : 0),
    ),
  );

  const scalability = clamp(
    Math.round(
      40 +
        signals.nfrScalabilityCount * 12 +
        signals.nfrPerformanceCount * 8 +
        (microserviceHeavy ? 25 : 0) +
        (patterns.includes("Event Driven") ? 10 : 0) +
        (monolith ? Math.min(20, signals.boundedContextCount * 3) : 0),
    ),
  );

  const risk = clamp(
    Math.round(
      20 +
        (microserviceHeavy ? 25 : 8) +
        (eventSourcing ? 18 : 0) +
        (signals.boundedContextCount >= 7 ? 10 : 0) +
        (signals.coveragePercent < 70 ? 12 : 0) +
        (monolith && signals.boundedContextCount >= 6 ? 15 : 0),
    ),
  );

  const maintainability = clamp(
    Math.round(
      75 -
        (microserviceHeavy ? 18 : 0) -
        (eventSourcing ? 12 : 0) +
        (patterns.includes("Hexagonal") || patterns.includes("Clean Architecture")
          ? 10
          : 0) +
        (monolith ? 8 : 0) -
        Math.max(0, signals.boundedContextCount - 5) * 3,
    ),
  );

  return {
    confidence: clamp(confidenceBase),
    risk,
    scalability,
    complexity,
    maintainability,
  };
}

export function buildTradeoffs(
  patterns: ArchitecturePattern[],
): ArchitectureTradeoff[] {
  const tradeoffs: ArchitectureTradeoff[] = [];
  if (patterns.includes("Modular Monolith")) {
    tradeoffs.push({
      topic: "Deployment unity",
      benefit: "One release train and shared transaction boundary",
      cost: "Scale and ownership lines must stay modular to avoid a ball of mud",
    });
  }
  if (patterns.includes("Microservices")) {
    tradeoffs.push({
      topic: "Independent evolution",
      benefit: "Contexts can scale and release on separate cadences",
      cost: "Distributed complexity, eventual consistency, and operational load",
    });
  }
  if (patterns.includes("Event Driven")) {
    tradeoffs.push({
      topic: "Temporal decoupling",
      benefit: "Contexts integrate asynchronously via domain events",
      cost: "Harder end-to-end reasoning and debugging across flows",
    });
  }
  if (patterns.includes("Hexagonal") || patterns.includes("Clean Architecture")) {
    tradeoffs.push({
      topic: "Dependency discipline",
      benefit: "Domain stays insulated from delivery mechanisms",
      cost: "More structural ceremony for simple features",
    });
  }
  if (patterns.includes("CQRS")) {
    tradeoffs.push({
      topic: "Read/write split",
      benefit: "Queries can evolve independently of write models",
      cost: "Duplication of models and synchronization overhead",
    });
  }
  if (patterns.includes("Event Sourcing")) {
    tradeoffs.push({
      topic: "State as history",
      benefit: "Full auditability and rebuildable projections",
      cost: "Highest conceptual and operational complexity",
    });
  }
  return tradeoffs;
}

export function buildMigrationPath(
  patterns: ArchitecturePattern[],
): string[] {
  const steps = [
    "Keep bounded contexts and aggregates as the primary modular seams",
    "Enforce architecture decision in Engineering Session before specialist architects run",
  ];
  if (patterns.includes("Modular Monolith")) {
    steps.push(
      "Start as a modular monolith with module boundaries matching bounded contexts",
    );
  }
  if (patterns.includes("Hexagonal") || patterns.includes("Clean Architecture")) {
    steps.push(
      "Introduce ports/adapters (or clean layers) around aggregates before adding delivery adapters",
    );
  }
  if (patterns.includes("CQRS")) {
    steps.push(
      "Separate command handlers from read models for high-query surfaces first",
    );
  }
  if (patterns.includes("Event Driven")) {
    steps.push(
      "Publish domain events at aggregate lifecycle boundaries already present in the Domain Model",
    );
  }
  if (patterns.includes("Microservices")) {
    steps.push(
      "Extract only high-churn or high-scale contexts after modular seams prove stable",
    );
  }
  if (patterns.includes("Event Sourcing")) {
    steps.push(
      "Adopt event sourcing only for aggregates with explicit lifecycle and audit needs",
    );
  }
  return steps;
}

export function buildFutureEvolution(
  patterns: ArchitecturePattern[],
  signals: DomainSignals,
): string[] {
  const future: string[] = [];
  if (patterns.includes("Modular Monolith")) {
    future.push(
      signals.boundedContextCount >= 4
        ? "Revisit service extraction if two or more contexts show independent scale pressure"
        : "Remain modular until bounded context count and NFRs justify distribution",
    );
  }
  if (!patterns.includes("CQRS") && signals.queryCount >= 3) {
    future.push("Consider CQRS if read-model pressure grows beyond write model needs");
  }
  if (!patterns.includes("Event Driven") && signals.eventCount >= 4) {
    future.push("Elevate event-driven integration if cross-context coupling increases");
  }
  if (patterns.includes("Microservices")) {
    future.push(
      "Consolidate accidental services if context map shows chatty synchronous coupling",
    );
  }
  future.push(
    "Re-run Software Architect when Domain Model version changes materially",
  );
  return future;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}
