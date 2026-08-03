export type RequirementPriority = "P0" | "P1" | "P2" | "P3";
export type RequirementStatus =
  | "draft"
  | "proposed"
  | "approved"
  | "rejected"
  | "deferred";

export type PackageStatus = "draft" | "approved" | "archived";

export type ScoreLevel = "low" | "medium" | "high" | "unknown";
export type PendingValue = string; // may be "unknown" | "pending" | concrete

export type TraceSource = {
  layer: "blueprint" | "intelligence";
  section: string;
  ref: string;
  excerpt?: string;
};

export type ScoreBreakdown = {
  value: number;
  factors: Array<{ label: string; contribution: number; note: string }>;
};

export type FunctionalRequirement = {
  id: string;
  title: string;
  description: string;
  businessValue: PendingValue;
  priority: RequirementPriority;
  complexity: ScoreLevel;
  complexityFactors: string[];
  risk: ScoreLevel;
  riskFactors: string[];
  dependencies: string[];
  actors: string[];
  triggers: string[];
  preconditions: string[];
  postconditions: string[];
  acceptanceCriteria: string[];
  estimatedStoryPoints: number | "unknown";
  estimatedDevelopmentTime: PendingValue;
  testabilityScore: ScoreBreakdown;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type NonFunctionalRequirement = {
  id: string;
  category: string;
  title: string;
  description: string;
  metric: PendingValue;
  target: string;
  measurableTarget: string;
  measurementMethod: PendingValue;
  priority: RequirementPriority;
  risk: ScoreLevel;
  riskFactors: string[];
  validationMethod: PendingValue;
  owner: PendingValue;
  monitoringStrategy: PendingValue;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type BusinessConstraint = {
  id: string;
  category: string;
  statement: string;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type TechnicalConstraint = {
  id: string;
  category: string;
  statement: string;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type Assumption = {
  id: string;
  statement: string;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type DependencyItem = {
  id: string;
  kind: "external_api" | "third_party" | "internal_module" | "service" | "blocking";
  name: string;
  description: string;
  blocks: string[];
  status: RequirementStatus;
  sources: TraceSource[];
};

export type AcceptanceItem = {
  id: string;
  level: "system" | "module" | "business";
  statement: string;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type RiskRequirement = {
  id: string;
  title: string;
  probability: string;
  impact: string;
  mitigation: string;
  owner: string;
  status: RequirementStatus;
  sources: TraceSource[];
};

export type TraceabilityRow = {
  requirementId: string;
  section:
    | "functional"
    | "non_functional"
    | "business_constraint"
    | "technical_constraint"
    | "assumption"
    | "dependency"
    | "acceptance"
    | "risk";
  title: string;
  blueprintSources: TraceSource[];
  intelligenceSources: TraceSource[];
  complete: boolean;
  defect?: string;
};

export type TraceabilityMatrix = {
  rows: TraceabilityRow[];
  completeCount: number;
  defectCount: number;
  coveragePercent: number;
};

export type SourceInventoryItem = {
  layer: "blueprint" | "intelligence";
  section: string;
  ref: string;
  label: string;
  present: boolean;
};

export type PackageHistoryEvent = {
  id: string;
  action:
    | "created"
    | "regenerated"
    | "enriched"
    | "approved"
    | "archived"
    | "commented";
  note: string;
  createdAt: string;
};

export type PackageDiff = {
  fromVersion: number | null;
  toVersion: number;
  summary: string;
  addedIds: string[];
  removedIds: string[];
  changedIds: string[];
  enrichmentNotes?: string[];
};

export type ReqGraphNode = {
  id: string;
  label: string;
  priority: RequirementPriority | "nfr";
  kind: "functional" | "non_functional";
};

export type ReqGraphEdge = {
  id: string;
  from: string;
  to: string;
};

export type RequirementDependencyGraph = {
  nodes: ReqGraphNode[];
  edges: ReqGraphEdge[];
  cycles: string[][];
};

export type RequirementConflict = {
  id: string;
  type:
    | "duplicate"
    | "circular_dependency"
    | "missing_dependency"
    | "priority_conflict"
    | "acceptance_conflict";
  severity: "warning" | "error";
  requirementIds: string[];
  summary: string;
};

export type CoverageCategory =
  | "Business"
  | "Security"
  | "Performance"
  | "Scalability"
  | "UX"
  | "API"
  | "Database"
  | "Deployment"
  | "QA";

export type CoverageCategoryResult = {
  category: CoverageCategory;
  percent: number;
  present: string[];
  missing: string[];
  factors: string[];
};

export type CoverageAnalysis = {
  categories: CoverageCategoryResult[];
  overallPercent: number;
};

export type CompletenessScore = {
  score: number;
  factors: Array<{
    key: string;
    label: string;
    weight: number;
    value: number;
    contribution: number;
    note: string;
  }>;
};

export type GapItem = {
  id: string;
  area:
    | "Features"
    | "Pages"
    | "APIs"
    | "Roles"
    | "Permissions"
    | "Data"
    | "Integrations"
    | "Security"
    | "Monitoring"
    | "Deployment";
  observation: string;
  relatedRequirementIds: string[];
};

export type GapAnalysis = {
  items: GapItem[];
};

export type RequirementsIntelligence = {
  dependencyGraph: RequirementDependencyGraph;
  conflicts: RequirementConflict[];
  coverage: CoverageAnalysis;
  completeness: CompletenessScore;
  gaps: GapAnalysis;
  enrichedAt: string;
};

export type RequirementsPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: PackageStatus;
  blueprintVersion: string;
  intelligenceVersion: string;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
  businessConstraints: BusinessConstraint[];
  technicalConstraints: TechnicalConstraint[];
  assumptions: Assumption[];
  dependencies: DependencyItem[];
  acceptance: AcceptanceItem[];
  risks: RiskRequirement[];
  sourceInventory: SourceInventoryItem[];
  traceability: TraceabilityMatrix;
  intelligence: RequirementsIntelligence | null;
  history: PackageHistoryEvent[];
  diff: PackageDiff;
  enrichmentRequiresRereview?: boolean;
};

export type RequirementsOverview = {
  projectId: string;
  startupName: string;
  current: RequirementsPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: PackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
