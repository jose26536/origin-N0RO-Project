export type BackendDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type BackendDecisionSource = {
  kind:
    | "domain_model"
    | "requirement"
    | "use_case"
    | "entity"
    | "session"
    | "software_architecture";
  ref: string;
};

export const BACKEND_FRAMEWORKS = [
  "NestJS",
  "FastAPI",
  "Go Fiber",
  "ASP.NET Core",
  "Spring Boot",
  "Laravel",
  "Express",
] as const;

export type BackendFramework = (typeof BACKEND_FRAMEWORKS)[number];

export const API_STYLES = ["REST", "GraphQL", "gRPC", "Hybrid"] as const;
export type ApiStyle = (typeof API_STYLES)[number];

export const AUTH_STRATEGIES = [
  "JWT",
  "OAuth",
  "Magic Link",
  "Session",
  "API Keys",
  "M2M",
] as const;
export type AuthStrategy = (typeof AUTH_STRATEGIES)[number];

export const AUTH_MODELS = [
  "RBAC",
  "ABAC",
  "Permissions",
  "Organization Roles",
  "Multi Tenant",
] as const;
export type AuthzModel = (typeof AUTH_MODELS)[number];

export const JOB_SYSTEMS = [
  "BullMQ",
  "Temporal",
  "RabbitMQ",
  "Kafka",
  "Redis Queue",
  "Workers",
  "Cron",
] as const;
export type JobSystem = (typeof JOB_SYSTEMS)[number];

export const STORAGE_OPTIONS = [
  "S3",
  "R2",
  "Supabase Storage",
  "Local",
  "CDN",
] as const;
export type StorageOption = (typeof STORAGE_OPTIONS)[number];

export const REALTIME_OPTIONS = [
  "WebSocket",
  "SSE",
  "Polling",
  "Hybrid",
] as const;
export type RealtimeOption = (typeof REALTIME_OPTIONS)[number];

export const AI_SERVICE_OPTIONS = [
  "Separate inference service",
  "Internal module",
  "External provider",
  "Queue inference",
  "Streaming inference",
] as const;
export type AiServiceOption = (typeof AI_SERVICE_OPTIONS)[number];

export type CriterionKey =
  | "developerExperience"
  | "performance"
  | "concurrency"
  | "scalability"
  | "memoryUsage"
  | "coldStart"
  | "community"
  | "hiring"
  | "maintainability"
  | "dddCompatibility"
  | "cqrsCompatibility"
  | "eventDrivenCompatibility"
  | "microserviceReadiness"
  | "testingEcosystem"
  | "documentation"
  | "learningCurve"
  | "enterpriseReadiness"
  | "pluginEcosystem"
  | "deploymentSimplicity";

export type FrameworkScorecard = {
  framework: BackendFramework;
  total: number;
  criteria: Record<CriterionKey, number>;
  summary: string;
};

export type BackendSignals = {
  entityCount: number;
  boundedContextCount: number;
  useCaseCount: number;
  eventCount: number;
  commandCount: number;
  queryCount: number;
  businessRuleCount: number;
  nfrSecurityCount: number;
  nfrPerformanceCount: number;
  nfrScalabilityCount: number;
  authRequirementCount: number;
  fileRequirementCount: number;
  realtimeRequirementCount: number;
  aiRequirementCount: number;
  backgroundJobHint: boolean;
  multiTenantHint: boolean;
  softwarePatterns: string[];
  prefersMicroservices: boolean;
  prefersCqrs: boolean;
  prefersEventDriven: boolean;
  prefersDddStyle: boolean;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
};

export type BackendRecommendationSlice = {
  primary: string;
  alternatives: string[];
  rationale: string;
};

export type BackendValidationIssue = {
  id: string;
  type:
    | "framework_mismatch"
    | "over_engineering"
    | "under_engineering"
    | "ddd_violation"
    | "service_explosion"
    | "performance_bottleneck"
    | "security_weakness"
    | "missing_abstraction";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type BackendArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "backend";
  status: BackendDecisionStatus;
  framework: BackendFramework;
  frameworkComparison: FrameworkScorecard[];
  api: BackendRecommendationSlice & { style: ApiStyle };
  authentication: BackendRecommendationSlice & {
    strategies: AuthStrategy[];
  };
  authorization: BackendRecommendationSlice & {
    models: AuthzModel[];
  };
  validation: BackendRecommendationSlice;
  jobs: BackendRecommendationSlice & { systems: JobSystem[] };
  storage: BackendRecommendationSlice & { options: StorageOption[] };
  realtime: BackendRecommendationSlice & { options: RealtimeOption[] };
  aiServices: BackendRecommendationSlice & { options: AiServiceOption[] };
  security: BackendRecommendationSlice & { controls: string[] };
  decision: string;
  rationale: string;
  alternatives: FrameworkScorecard[];
  pros: string[];
  cons: string[];
  riskScore: number;
  confidence: number;
  migrationPath: string[];
  evidence: string[];
  dependencies: string[];
  blockingIssues: string[];
  reviewNotes: string[];
  groundedDomainObjects: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  signals: BackendSignals;
  architectureValidation: BackendValidationIssue[];
  sources: BackendDecisionSource[];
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
