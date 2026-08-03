export type CtoReviewStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type GovernanceVerdict =
  | "approve"
  | "reject"
  | "needs_review"
  | "needs_rework"
  | "blocked";

export type CtoDecisionSource = {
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
    | "security_architecture"
    | "performance_architecture"
    | "scalability_architecture";
  ref: string;
};

export type ArchitectLane =
  | "software"
  | "backend"
  | "database"
  | "api"
  | "security"
  | "performance"
  | "scalability";

export type CrossValidationPair = {
  id: string;
  from: ArchitectLane;
  to: ArchitectLane;
  status: "aligned" | "warning" | "conflict";
  summary: string;
  refs: string[];
};

export type ConflictMatrixCell = {
  id: string;
  type:
    | "architecture"
    | "framework"
    | "database"
    | "api"
    | "security"
    | "performance"
    | "scaling"
    | "cost"
    | "missing_decision"
    | "circular_dependency"
    | "invalid_assumption";
  severity: "low" | "medium" | "high" | "critical";
  architects: ArchitectLane[];
  summary: string;
  refs: string[];
};

export type DependencyNode = {
  id: ArchitectLane | "packages";
  label: string;
  status: "approved" | "missing" | "draft" | "review" | "blocked";
  dependsOn: string[];
};

export type DependencyEdge = {
  from: string;
  to: string;
  valid: boolean;
  note: string;
};

export type DependencyReport = {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  broken: string[];
  missingApprovals: string[];
  invalidOrder: string[];
  unresolvedBlockers: string[];
};

export type RiskAnalysis = {
  engineeringRisk: number;
  deliveryRisk: number;
  maintainability: number;
  complexity: number;
  operationalRisk: number;
  technicalDebt: number;
  vendorLockIn: number;
  futureMigrationRisk: number;
  overall: number;
};

export type ArchitectScore = {
  architect: ArchitectLane;
  confidence: number;
  risk: number;
  status: string;
};

export type ConfidenceReport = {
  overall: number;
  consistency: number;
  perArchitect: ArchitectScore[];
};

export type ReadinessReport = {
  readiness: number;
  productionReadiness: number;
  enterpriseReadiness: number;
  factors: string[];
};

export type GovernanceRecommendation = {
  id: string;
  action: string;
  target: ArchitectLane | "session" | "packages";
  summary: string;
};

export type CtoReviewDecision = {
  id: string;
  sessionId: string;
  architect: "cto";
  status: CtoReviewStatus;
  governance: GovernanceVerdict;
  decision: string;
  rationale: string;
  crossValidation: CrossValidationPair[];
  conflictMatrix: ConflictMatrixCell[];
  dependencyReport: DependencyReport;
  riskAnalysis: RiskAnalysis;
  confidence: ConfidenceReport;
  readiness: ReadinessReport;
  recommendations: GovernanceRecommendation[];
  blockingIssues: string[];
  reviewNotes: string[];
  evidence: string[];
  dependencies: string[];
  alternatives: string[];
  tradeoffs: Array<{ topic: string; benefit: string; cost: string }>;
  risks: string[];
  riskScore: number;
  confidenceScore: number;
  groundedDomainObjects: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedContexts: string[];
  sources: CtoDecisionSource[];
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
