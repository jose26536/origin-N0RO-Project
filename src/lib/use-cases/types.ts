export type PackageStatus = "draft" | "approved" | "archived";

export type UseCase = {
  id: string;
  name: string;
  description: string;
  primaryActor: string;
  secondaryActors: string[];
  goal: string;
  businessValue: string;
  trigger: string;
  preconditions: string[];
  mainSuccessFlow: string[];
  alternativeFlows: string[];
  exceptions: string[];
  postConditions: string[];
  businessRules: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
  relatedRequirements: string[];
  priority: string;
  complexity: string;
  estimatedStoryPoints: number | "unknown";
};

export type FlowStep = {
  id: string;
  label: string;
};

export type SystemFlow = {
  id: string;
  name: string;
  relatedRequirementIds: string[];
  relatedUseCaseIds: string[];
  steps: FlowStep[];
};

export type JourneyNode = {
  id: string;
  role: string;
  label: string;
  useCaseId: string;
};

export type JourneyEdge = {
  id: string;
  from: string;
  to: string;
};

export type UserJourneyMap = {
  nodes: JourneyNode[];
  edges: JourneyEdge[];
  roles: string[];
};

export type StateMachine = {
  id: string;
  entity: string;
  relatedRequirementIds: string[];
  states: string[];
  transitions: Array<{ from: string; to: string; on: string }>;
};

export type PermissionRow = {
  role: string;
  action: string;
  resource: string;
  businessRule: string;
  relatedUseCaseIds: string[];
};

export type SequenceDiagram = {
  id: string;
  name: string;
  relatedRequirementIds: string[];
  relatedUseCaseIds: string[];
  mermaid: string;
};

export type UseCaseCoverage = {
  coveredRequirementIds: string[];
  uncoveredRequirementIds: string[];
  coveragePercent: number;
};

export type UseCaseValidationIssue = {
  id: string;
  type:
    | "duplicate_use_case"
    | "circular_flow"
    | "impossible_flow"
    | "missing_actor"
    | "missing_business_rule";
  severity: "warning" | "error";
  useCaseIds: string[];
  summary: string;
};

export type PackageHistoryEvent = {
  id: string;
  action: "created" | "regenerated" | "approved" | "archived" | "commented";
  note: string;
  createdAt: string;
};

export type PackageDiff = {
  fromVersion: number | null;
  toVersion: number;
  summary: string;
  addedUseCaseIds: string[];
  removedUseCaseIds: string[];
  changedUseCaseIds: string[];
};

export type UseCasesPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: PackageStatus;
  requirementsPackageId: string;
  requirementsPackageVersion: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  useCases: UseCase[];
  systemFlows: SystemFlow[];
  journey: UserJourneyMap;
  stateMachines: StateMachine[];
  permissions: PermissionRow[];
  sequences: SequenceDiagram[];
  coverage: UseCaseCoverage;
  validation: UseCaseValidationIssue[];
  history: PackageHistoryEvent[];
  diff: PackageDiff;
  comments: Array<{ id: string; body: string; createdAt: string }>;
};

export type UseCasesOverview = {
  projectId: string;
  startupName: string;
  requirementsPackageId: string | null;
  requirementsPackageVersion: number | null;
  requirementsStatus: PackageStatus | null;
  current: UseCasesPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: PackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
