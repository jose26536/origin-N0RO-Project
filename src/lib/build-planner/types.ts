export type BuildPlannerStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export const BUILD_PACKAGES = [
  "Database",
  "Backend",
  "Authentication",
  "API",
  "Frontend",
  "Security Hardening",
  "Performance",
  "Testing",
  "Monitoring",
  "Documentation",
  "Deployment",
] as const;

export type BuildPackageId = (typeof BUILD_PACKAGES)[number];

export type ExecutionNode = {
  id: BuildPackageId;
  label: string;
  dependsOn: BuildPackageId[];
};

export type ExecutionEdge = {
  id: string;
  from: BuildPackageId;
  to: BuildPackageId;
};

export type DependencyMatrixRow = {
  packageId: BuildPackageId;
  dependsOn: BuildPackageId[];
  requiredBefore: BuildPackageId[];
  parallelWith: BuildPackageId[];
  blockedBy: BuildPackageId[];
};

export type ParallelGroup = {
  id: string;
  label: string;
  packages: BuildPackageId[];
};

export type BuildPhase = {
  id: string;
  name: string;
  order: number;
  packages: BuildPackageId[];
  storyPoints: number;
  complexity: "low" | "medium" | "high";
  durationDays: number;
  risk: "low" | "medium" | "high";
};

export type Milestone = {
  id: string;
  name: string;
  afterPhaseId: string;
  summary: string;
};

export type EffortEstimate = {
  phaseId: string;
  storyPoints: number;
  complexity: "low" | "medium" | "high";
  durationDays: number;
  risk: "low" | "medium" | "high";
};

export type RiskTimelineItem = {
  id: string;
  kind:
    | "blocking"
    | "critical"
    | "dependency"
    | "high_cost"
    | "long_running";
  summary: string;
  phaseId: string | null;
  refs: string[];
};

export type BottleneckFinding = {
  id: string;
  type:
    | "single_point_of_failure"
    | "dependency_bottleneck"
    | "critical_service"
    | "serial_chain"
    | "low_parallelism";
  severity: "low" | "medium" | "high";
  summary: string;
  refs: string[];
};

export type ResourceNeed = {
  phaseId: string;
  backendEngineers: number;
  frontendEngineers: number;
  qaEngineers: number;
  devops: number;
  aiEngineers: number;
  designers: number;
  product: number;
};

export type BuildValidationIssue = {
  id: string;
  type:
    | "circular_dependency"
    | "impossible_order"
    | "missing_dependency"
    | "missing_package"
    | "unapproved_architect"
    | "missing_domain_coverage";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type BuildPlannerSignals = {
  entityCount: number;
  relationshipCount: number;
  useCaseCount: number;
  commandCount: number;
  queryCount: number;
  boundedContextCount: number;
  highPriorityFrCount: number;
  softwarePatterns: string[];
  backendFramework: string;
  database: string;
  apiStyle: string;
  securityStrategy: string;
  peakRps: number;
  ctoGovernance: string;
  ctoConfidence: number;
  ctoReadiness: number;
  ctoRisk: number;
};

export type BuildPlanPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: BuildPlannerStatus;
  engineeringSessionId: string;
  engineeringSessionVersion: number;
  ctoReviewId: string;
  executionGraph: {
    nodes: ExecutionNode[];
    edges: ExecutionEdge[];
  };
  dependencyMatrix: DependencyMatrixRow[];
  criticalPath: BuildPackageId[];
  parallelGroups: ParallelGroup[];
  phases: BuildPhase[];
  milestones: Milestone[];
  effort: EffortEstimate[];
  riskTimeline: RiskTimelineItem[];
  bottlenecks: BottleneckFinding[];
  resources: ResourceNeed[];
  executionReadiness: number;
  validation: BuildValidationIssue[];
  signals: BuildPlannerSignals;
  evidence: string[];
  dependencies: string[];
  reviewNotes: string[];
  comments: Array<{ id: string; body: string; createdAt: string }>;
  history: Array<{
    id: string;
    action: string;
    note: string;
    createdAt: string;
  }>;
  audit: Array<{
    id: string;
    action: string;
    actor: string;
    targetType: string;
    targetId: string;
    note: string;
    createdAt: string;
  }>;
  diff: {
    fromVersion: number | null;
    toVersion: number;
    summary: string;
  };
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type BuildPlannerOverview = {
  projectId: string;
  startupName: string;
  engineeringSessionId: string | null;
  engineeringSessionVersion: number | null;
  engineeringSessionStatus: BuildPlannerStatus | null;
  ctoReviewId: string | null;
  ctoReviewStatus: string | null;
  current: BuildPlanPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: BuildPlannerStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
