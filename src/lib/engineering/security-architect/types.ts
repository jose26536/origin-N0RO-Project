export type SecurityDecisionStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type SecurityDecisionSource = {
  kind:
    | "domain_model"
    | "requirement"
    | "use_case"
    | "entity"
    | "session"
    | "software_architecture"
    | "backend_architecture"
    | "database_architecture"
    | "api_architecture";
  ref: string;
};

export const AUTH_STRATEGIES = [
  "JWT",
  "OAuth2",
  "OpenID Connect",
  "Magic Link",
  "Session Authentication",
  "API Keys",
  "Machine-to-Machine Authentication",
] as const;

export type AuthStrategyChoice = (typeof AUTH_STRATEGIES)[number];

export const AUTHZ_MODELS = [
  "RBAC",
  "ABAC",
  "PBAC",
  "Resource Permissions",
  "Organization Roles",
  "Multi-Tenant Isolation",
] as const;

export type AuthzModelChoice = (typeof AUTHZ_MODELS)[number];

export type AuthCriterion =
  | "userExperience"
  | "federationFit"
  | "apiFit"
  | "serviceToService"
  | "statelessness"
  | "revocationEase"
  | "opsSimplicity"
  | "complianceFit"
  | "phishingResistance"
  | "enterpriseReadiness";

export type AuthScorecard = {
  strategy: AuthStrategyChoice;
  total: number;
  criteria: Record<AuthCriterion, number>;
  summary: string;
};

export type SecuritySignals = {
  entityCount: number;
  relationshipCount: number;
  useCaseCount: number;
  commandCount: number;
  queryCount: number;
  eventCount: number;
  boundedContextCount: number;
  authRequirementCount: number;
  piiRequirementCount: number;
  paymentRequirementCount: number;
  healthRequirementCount: number;
  multiTenantHint: boolean;
  organizationHint: boolean;
  m2mHint: boolean;
  publicApiHint: boolean;
  webhookHint: boolean;
  realtimeHint: boolean;
  complianceHints: string[];
  prefersMicroservices: boolean;
  prefersEventDriven: boolean;
  backendAuthStrategies: string[];
  backendAuthzModels: string[];
  apiSecurityControls: string[];
  apiStyle: string;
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

export type ThreatFinding = {
  id: string;
  category:
    | "injection"
    | "broken_authentication"
    | "privilege_escalation"
    | "sensitive_data_exposure"
    | "ssrf"
    | "csrf"
    | "idor"
    | "supply_chain";
  severity: "low" | "medium" | "high" | "critical";
  summary: string;
  refs: string[];
};

export type SecurityValidationIssue = {
  id: string;
  type:
    | "missing_authentication"
    | "missing_authorization"
    | "weak_encryption"
    | "missing_audit_logs"
    | "secret_risk"
    | "compliance_gap"
    | "api_security_gap"
    | "infrastructure_risk";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type SecurityArchitectureDecision = {
  id: string;
  sessionId: string;
  architect: "security";
  status: SecurityDecisionStatus;
  authentication: Slice & {
    strategy: AuthStrategyChoice;
    comparison: AuthScorecard[];
  };
  authorization: Slice & { models: AuthzModelChoice[] };
  identity: Slice & { practices: string[] };
  secrets: Slice & { practices: string[] };
  encryption: Slice & { controls: string[] };
  apiSecurity: Slice & { controls: string[] };
  dataProtection: Slice & { controls: string[] };
  infrastructure: Slice & { controls: string[] };
  compliance: Slice & {
    frameworks: string[];
    assessment: string[];
  };
  threatModel: {
    primary: string;
    findings: ThreatFinding[];
    alternatives: string[];
    rationale: string;
  };
  decision: string;
  rationale: string;
  alternatives: AuthScorecard[];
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
  signals: SecuritySignals;
  architectureValidation: SecurityValidationIssue[];
  sources: SecurityDecisionSource[];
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
