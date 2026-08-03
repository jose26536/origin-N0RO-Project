export type DatabaseDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type DatabaseDecisionSource = {
  kind:
    | "domain_model"
    | "requirement"
    | "use_case"
    | "entity"
    | "session"
    | "software_architecture"
    | "backend_architecture";
  ref: string;
};

export const DATABASES = [
  "PostgreSQL",
  "MySQL",
  "MariaDB",
  "MongoDB",
  "CockroachDB",
  "DynamoDB",
  "ScyllaDB",
  "SQLite",
] as const;

export type DatabaseEngine = (typeof DATABASES)[number];

export const ORMS = [
  "Prisma",
  "Drizzle",
  "TypeORM",
  "Hibernate",
  "Entity Framework",
  "Raw SQL",
] as const;

export type OrmChoice = (typeof ORMS)[number];

export const CACHES = [
  "Redis",
  "Valkey",
  "Memcached",
  "No Cache",
  "Hybrid",
] as const;

export type CacheChoice = (typeof CACHES)[number];

export const SEARCH_OPTIONS = [
  "PostgreSQL Full Text",
  "OpenSearch",
  "Elasticsearch",
  "Meilisearch",
  "None",
] as const;

export type SearchChoice = (typeof SEARCH_OPTIONS)[number];

export type DbCriterionKey =
  | "acid"
  | "transactions"
  | "joins"
  | "scalability"
  | "horizontalScaling"
  | "verticalScaling"
  | "partitioning"
  | "replication"
  | "performance"
  | "writeThroughput"
  | "readThroughput"
  | "storageCost"
  | "cloudCompatibility"
  | "backupStrategy"
  | "recoveryStrategy"
  | "analytics"
  | "search"
  | "geoDistribution"
  | "developerExperience"
  | "operationalComplexity"
  | "enterpriseReadiness";

export type DatabaseScorecard = {
  database: DatabaseEngine;
  total: number;
  criteria: Record<DbCriterionKey, number>;
  summary: string;
};

export type DatabaseSignals = {
  entityCount: number;
  relationshipCount: number;
  aggregateCount: number;
  boundedContextCount: number;
  useCaseCount: number;
  eventCount: number;
  queryCount: number;
  commandCount: number;
  businessRuleCount: number;
  nfrScalabilityCount: number;
  nfrPerformanceCount: number;
  nfrAnalyticsCount: number;
  searchRequirementCount: number;
  multiTenantHint: boolean;
  geoHint: boolean;
  prefersMicroservices: boolean;
  prefersCqrs: boolean;
  prefersEventDriven: boolean;
  prefersEventSourcing: boolean;
  backendFramework: string;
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

export type DatabaseValidationIssue = {
  id: string;
  type:
    | "bad_schema_choice"
    | "over_indexing"
    | "missing_indexes"
    | "wrong_database"
    | "scalability_bottleneck"
    | "performance_risk"
    | "storage_risk";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type DatabaseArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "database";
  status: DatabaseDecisionStatus;
  database: DatabaseEngine;
  databaseComparison: DatabaseScorecard[];
  orm: Slice & { choice: OrmChoice };
  cache: Slice & { choice: CacheChoice };
  search: Slice & { choice: SearchChoice };
  dataStrategy: Slice & { tactics: string[] };
  indexStrategy: Slice & { indexes: string[] };
  storageStrategy: Slice;
  migrationStrategy: Slice;
  decision: string;
  rationale: string;
  alternatives: DatabaseScorecard[];
  riskAnalysis: string[];
  confidence: number;
  riskScore: number;
  evidence: string[];
  dependencies: string[];
  reviewNotes: string[];
  groundedDomainObjects: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  signals: DatabaseSignals;
  architectureValidation: DatabaseValidationIssue[];
  sources: DatabaseDecisionSource[];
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
