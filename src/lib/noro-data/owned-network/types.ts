export type OwnedSourceStatus = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

export type OwnedSourceType =
  | "government"
  | "open_index"
  | "open_scholarly"
  | "web_fetch"
  | "company_registry"
  | "licensed_provider"
  | "noro_store";

export type AcquisitionMethod =
  | "official_http"
  | "cdx_index"
  | "html_fetch"
  | "api_key"
  | "disabled";

export type DataClass =
  | "company"
  | "domain"
  | "product"
  | "location"
  | "job"
  | "content_metadata"
  | "topic"
  | "identifier";

export type OwnedSource = {
  sourceId: string;
  sourceName: string;
  sourceType: OwnedSourceType;
  acquisitionMethod: AcquisitionMethod;
  dataClasses: DataClass[];
  license: string;
  commercialUseAllowed: boolean;
  storageAllowed: boolean;
  redistributionAllowed: boolean;
  derivedIntelligenceAllowed: boolean;
  attributionRequired: string | null;
  refreshPolicy: string;
  estimatedCost: { amountUsd: number; kind: "FACT" | "ASSUMPTION"; note: string };
  status: OwnedSourceStatus;
  bulkIngestAllowed: boolean;
  permittedBehaviors: string[];
  notes: string;
};

export type SourceRecord = {
  sourceId: string;
  externalId: string;
  name: string;
  legalName?: string | null;
  domain?: string | null;
  website?: string | null;
  country?: string | null;
  region?: string | null;
  industry?: string | null;
  description?: string | null;
  identifiers: Record<string, string>;
  publicProfiles?: string[];
  observedAt: string;
  raw: Record<string, unknown>;
  costUsd: number;
  contentHash: string;
};

export type MatchDecision = "MATCHED" | "POSSIBLE_MATCH" | "UNRESOLVED" | "CONFLICT";

export type EntityMatch = {
  leftId: string;
  rightId: string;
  decision: MatchDecision;
  confidence: number;
  matchReasons: string[];
};

export type CanonicalCompany = {
  id: string;
  name: string;
  legalName: string | null;
  domain: string | null;
  website: string | null;
  country: string | null;
  region: string | null;
  industry: string | null;
  description: string | null;
  companyClass: "public_issuer" | "research_institution" | "private_company" | "organization";
  identifiers: Record<string, string>;
  publicProfiles: string[];
  products: string[];
  locations: string[];
  sourceProvenance: Array<{
    sourceId: string;
    externalId: string;
    observedAt: string;
    contentHash: string;
  }>;
  firstSeenAt: string;
  lastSeenAt: string;
  confidence: number;
  completeness: number;
  sourceCount: number;
  lastVerifiedAt: string;
  classification: CompanyClassification | null;
  quality: CompanyQuality | null;
  topics: string[];
};

export type CompanyClassification = {
  industry: string | null;
  subindustry: string | null;
  businessModel: string | null;
  customerType: string | null;
  technology: string | null;
  productCategory: string | null;
  geography: string | null;
  companyStage: string | null;
  topics: string[];
  confidence: number;
  evidence: string[];
  version: string;
};

export type CompanyQuality = {
  score: number;
  completeness: number;
  freshness: number;
  confidence: number;
  sourceCount: number;
  lastVerifiedAt: string;
  issues: string[];
};

export type JobState = {
  id: string;
  sourceId: string;
  status: "queued" | "running" | "checkpointed" | "completed" | "failed" | "cancelled";
  cursor: string;
  fetched: number;
  accepted: number;
  rejected: number;
  duplicates: number;
  costUsd: number;
  ceiling: number;
  error: string | null;
  startedAt: string;
  updatedAt: string;
};

export type DemandSignal = {
  category: string;
  queryHash: string;
  count: number;
  lastSeenAt: string;
};

export type OwnedReport = {
  rawRecords: number;
  canonicalCompanies: number;
  publicCompanies: number;
  privateCompanies: number;
  researchInstitutions: number;
  multiSourceCompanies: number;
  domains: number;
  people: number;
  contacts: number;
  jobs: number;
  contentObservations: number;
  historicalSnapshots: number;
  changeEvents: number;
  signals: number;
  duplicatesRemoved: number;
  conflicts: number;
  unresolved: number;
  possibleMatches: number;
  averageConfidence: number;
  averageSourceCount: number;
  domainCoverage: number;
  multiSourceMatchRate: number;
  freshness: number;
  conflictRate: number;
  unresolvedRate: number;
  dedupRate: number;
  acquisitionCostUsd: number;
  costPerUsefulCompany: number | null;
  bySource: Record<
    string,
    { fetched: number; accepted: number; rejected: number; costUsd: number }
  >;
  storeHitRatio: number;
  providerCallsAvoided: number;
  aiCalls: number;
  aiCostUsd: number;
  aiCacheHitRate: number;
  agentRuns: number;
  policyBlocks: number;
};

export type TypedField<T = string> = {
  value: T;
  source: string;
  sourceId: string;
  sourceUrl?: string | null;
  observedAt: string;
  confidence: number;
  extractionMethod: "deterministic" | "rule" | "ai";
};

export type AgentType =
  | "orchestrator"
  | "sec_edgar"
  | "openalex"
  | "common_crawl"
  | "company_website"
  | "jobs"
  | "content_discovery"
  | "structuring"
  | "classification"
  | "entity_resolution"
  | "deduplication"
  | "quality"
  | "history"
  | "graph"
  | "ask"
  | "intent"
  | "query_planner"
  | "result_verifier"
  | "private_discovery"
  | "people";

export type AgentRunStatus =
  | "QUEUED"
  | "RUNNING"
  | "WAITING"
  | "COMPLETED"
  | "PARTIAL"
  | "FAILED"
  | "BLOCKED_POLICY";

export type AgentRun = {
  jobId: string;
  agentType: AgentType;
  objective: string;
  source: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  status: AgentRunStatus;
  confidence: number;
  provenance: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  cost: number;
  errors: string[];
  retryCount: number;
};
