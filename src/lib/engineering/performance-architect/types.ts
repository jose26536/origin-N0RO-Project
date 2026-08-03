export type PerfDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type PerfDecisionSource = {
  kind:
    | "domain_model"
    | "requirement"
    | "use_case"
    | "entity"
    | "session"
    | "software_architecture"
    | "backend_architecture"
    | "database_architecture"
    | "api_architecture"
    | "security_architecture";
  ref: string;
};

export const CACHE_OPTIONS = [
  "Redis",
  "Valkey",
  "CDN",
  "Edge Cache",
  "Browser Cache",
  "API Cache",
  "Query Cache",
  "Materialized Views",
] as const;

export type CacheOption = (typeof CACHE_OPTIONS)[number];

export const QUEUE_OPTIONS = [
  "BullMQ",
  "Kafka",
  "RabbitMQ",
  "Temporal",
  "Redis Queue",
  "Background Workers",
] as const;

export type QueueOption = (typeof QUEUE_OPTIONS)[number];

export const SCALING_OPTIONS = [
  "Vertical Scaling",
  "Horizontal Scaling",
  "Auto Scaling",
  "Sharding",
  "Read Replicas",
  "Partitioning",
  "Multi Region",
  "Geo Replication",
] as const;

export type ScalingOption = (typeof SCALING_OPTIONS)[number];

export type Slice = {
  primary: string;
  alternatives: string[];
  rationale: string;
};

export type CapacityEstimates = {
  dailyUsers: number;
  monthlyUsers: number;
  concurrentUsers: number;
  peakRequests: number;
  peakWrites: number;
  peakReads: number;
  requestsPerSecond: number;
  transactionsPerSecond: number;
  storageGrowthGbPerMonth: number;
  bandwidthGrowthGbPerMonth: number;
};

export type LatencyEstimates = {
  apiMs: number;
  databaseMs: number;
  cacheMs: number;
  queueMs: number;
  realtimeMs: number;
  coldStartMs: number;
  aiInferenceMs: number;
};

export type BottleneckFinding = {
  id: string;
  area:
    | "database"
    | "cpu"
    | "memory"
    | "queue"
    | "cache"
    | "network"
    | "storage"
    | "ai";
  severity: "low" | "medium" | "high" | "critical";
  summary: string;
  refs: string[];
};

export type CostProjection = {
  infrastructure: number;
  database: number;
  cache: number;
  bandwidth: number;
  ai: number;
  queue: number;
  storage: number;
  monthlyTotal: number;
  currency: "USD";
};

export type PerfValidationIssue = {
  id: string;
  type:
    | "performance_risk"
    | "scaling_risk"
    | "single_point_of_failure"
    | "cache_miss_risk"
    | "queue_saturation"
    | "hot_partition"
    | "expensive_query"
    | "infrastructure_weakness";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type PerformanceSignals = {
  entityCount: number;
  relationshipCount: number;
  useCaseCount: number;
  commandCount: number;
  queryCount: number;
  eventCount: number;
  boundedContextCount: number;
  nfrPerformanceCount: number;
  nfrScalabilityCount: number;
  listHeavyHint: boolean;
  realtimeHint: boolean;
  searchHint: boolean;
  aiHint: boolean;
  backgroundJobHint: boolean;
  multiTenantHint: boolean;
  geoHint: boolean;
  prefersMicroservices: boolean;
  prefersCqrs: boolean;
  prefersEventDriven: boolean;
  backendFramework: string;
  backendJobs: string;
  backendRealtime: string;
  database: string;
  cacheFromDb: string;
  apiStyle: string;
  apiPagination: string;
  securityRiskScore: number;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  softwarePatterns: string[];
};

export type PerformanceArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "performance";
  status: PerfDecisionStatus;
  capacity: CapacityEstimates & { summary: string; assumptions: string[] };
  latency: LatencyEstimates & { summary: string };
  bottlenecks: BottleneckFinding[];
  cache: Slice & {
    options: CacheOption[];
    invalidation: string;
    ttlStrategy: string;
  };
  cost: CostProjection & { summary: string };
  resilience: Slice & { controls: string[] };
  decision: string;
  rationale: string;
  alternatives: string[];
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
  signals: PerformanceSignals;
  architectureValidation: PerfValidationIssue[];
  sources: PerfDecisionSource[];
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

export type ScalabilityArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "scalability";
  status: PerfDecisionStatus;
  capacity: CapacityEstimates & { summary: string };
  queues: Slice & {
    options: QueueOption[];
    retryPolicy: string;
    deadLetter: string;
  };
  scaling: Slice & { strategies: ScalingOption[] };
  bottlenecks: BottleneckFinding[];
  cost: CostProjection & { summary: string };
  decision: string;
  rationale: string;
  alternatives: string[];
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
  signals: PerformanceSignals;
  architectureValidation: PerfValidationIssue[];
  sources: PerfDecisionSource[];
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
