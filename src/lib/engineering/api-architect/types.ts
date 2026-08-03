export type ApiDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type ApiDecisionSource = {
  kind:
    | "domain_model"
    | "requirement"
    | "use_case"
    | "entity"
    | "session"
    | "software_architecture"
    | "backend_architecture"
    | "database_architecture";
  ref: string;
};

export const API_STYLES = [
  "REST",
  "GraphQL",
  "gRPC",
  "WebSocket APIs",
  "Hybrid REST + GraphQL",
  "Hybrid REST + gRPC",
] as const;

export type ApiStyleChoice = (typeof API_STYLES)[number];

export const VERSIONING_STRATEGIES = [
  "URI Versioning",
  "Header Versioning",
  "Media Type Versioning",
  "Date-based Versioning",
] as const;

export type VersioningStrategy = (typeof VERSIONING_STRATEGIES)[number];

export const PAGINATION_STRATEGIES = [
  "Offset",
  "Cursor",
  "Keyset",
  "Infinite Scroll APIs",
] as const;

export type PaginationStrategy = (typeof PAGINATION_STRATEGIES)[number];

export type ApiStyleCriterion =
  | "resourceFit"
  | "queryFlexibility"
  | "realtimeFit"
  | "serviceToService"
  | "cachingEase"
  | "tooling"
  | "clientComplexity"
  | "evolutionSafety"
  | "performance"
  | "opsSimplicity";

export type ApiStyleScorecard = {
  style: ApiStyleChoice;
  total: number;
  criteria: Record<ApiStyleCriterion, number>;
  summary: string;
};

export type ApiSignals = {
  entityCount: number;
  relationshipCount: number;
  useCaseCount: number;
  queryCount: number;
  commandCount: number;
  eventCount: number;
  boundedContextCount: number;
  searchRequirementCount: number;
  realtimeRequirementCount: number;
  authRequirementCount: number;
  bulkHint: boolean;
  listHeavyHint: boolean;
  webhookHint: boolean;
  prefersMicroservices: boolean;
  prefersCqrs: boolean;
  prefersEventDriven: boolean;
  backendApiStyle: string;
  backendAuthStrategies: string[];
  backendRealtime: string;
  database: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  softwarePatterns: string[];
};

export type Slice = {
  primary: string;
  alternatives: string[];
  rationale: string;
};

export type ApiValidationIssue = {
  id: string;
  type:
    | "over_fetching"
    | "under_fetching"
    | "chatty_apis"
    | "breaking_changes"
    | "missing_versioning"
    | "pagination_risk"
    | "inconsistent_resources"
    | "security_gap";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type ApiArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "api";
  status: ApiDecisionStatus;
  apiStyle: ApiStyleChoice;
  styleComparison: ApiStyleScorecard[];
  versioning: Slice & { strategy: VersioningStrategy };
  resources: Slice & { practices: string[] };
  pagination: Slice & { strategy: PaginationStrategy };
  responses: Slice & { standards: string[] };
  security: Slice & { controls: string[] };
  performance: Slice & { tactics: string[] };
  documentation: Slice & { formats: string[] };
  events: Slice & { channels: string[] };
  decision: string;
  rationale: string;
  alternatives: ApiStyleScorecard[];
  tradeoffs: Array<{ topic: string; benefit: string; cost: string }>;
  risks: string[];
  confidence: number;
  riskScore: number;
  evidence: string[];
  dependencies: string[];
  reviewNotes: string[];
  migrationPath: string[];
  groundedDomainObjects: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  signals: ApiSignals;
  architectureValidation: ApiValidationIssue[];
  sources: ApiDecisionSource[];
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
