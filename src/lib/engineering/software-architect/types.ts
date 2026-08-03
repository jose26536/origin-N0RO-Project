export type ArchitectureDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type ArchitectureDecisionSource = {
  kind: "domain_model" | "requirement" | "use_case" | "entity" | "session";
  ref: string;
};

export const ARCHITECTURE_PATTERNS = [
  "Modular Monolith",
  "Microservices",
  "Event Driven",
  "Hexagonal",
  "Clean Architecture",
  "CQRS",
  "Event Sourcing",
] as const;

export type ArchitecturePattern = (typeof ARCHITECTURE_PATTERNS)[number];

export type ArchitectureScores = {
  confidence: number;
  risk: number;
  scalability: number;
  complexity: number;
  maintainability: number;
};

export type DomainSignals = {
  entityCount: number;
  aggregateCount: number;
  boundedContextCount: number;
  useCaseCount: number;
  businessRuleCount: number;
  eventCount: number;
  commandCount: number;
  queryCount: number;
  relationshipCount: number;
  moduleCount: number;
  nfrScalabilityCount: number;
  nfrPerformanceCount: number;
  highPriorityFrCount: number;
  coveragePercent: number;
  contextNames: string[];
  entityIds: string[];
  requirementIds: string[];
  useCaseIds: string[];
};

export type ArchitectureAlternative = {
  patterns: ArchitecturePattern[];
  summary: string;
  score: number;
};

export type ArchitectureTradeoff = {
  topic: string;
  benefit: string;
  cost: string;
};

export type SoftwareArchitectureValidationIssue = {
  id: string;
  type:
    | "architecture_conflict"
    | "too_many_bounded_contexts"
    | "over_engineering"
    | "under_engineering"
    | "circular_dependency"
    | "missing_modules"
    | "service_explosion"
    | "monolith_risk"
    | "microservice_risk";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type SoftwareArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "software";
  status: ArchitectureDecisionStatus;
  /** Primary + compatible supporting patterns */
  decision: ArchitecturePattern[];
  rationale: string;
  optionsConsidered: ArchitectureAlternative[];
  pros: string[];
  cons: string[];
  confidence: number;
  evidence: string[];
  groundedDomainObjects: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  scores: ArchitectureScores;
  migrationPath: string[];
  futureEvolution: string[];
  tradeoffs: ArchitectureTradeoff[];
  signals: DomainSignals;
  validation: SoftwareArchitectureValidationIssue[];
  sources: ArchitectureDecisionSource[];
  comments: Array<{ id: string; body: string; createdAt: string }>;
  history: Array<{
    id: string;
    action: string;
    note: string;
    createdAt: string;
  }>;
  version: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};
