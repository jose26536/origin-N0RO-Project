import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ApiPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ApiOperationKind =
  | "read"
  | "create"
  | "update"
  | "delete"
  | "search"
  | "bulk"
  | "async"
  | "event"
  | "streaming";

export type ApiResourceSpec = {
  id: string;
  name: string;
  ownerContextId: string;
  ownerContextName: string;
  entityId: string | null;
  useCaseIds: string[];
  commandIds: string[];
  queryIds: string[];
  operations: ApiOperationKind[];
  purpose: string;
};

export type ApiContractSpec = {
  id: string;
  resourceId: string;
  kind: "input" | "output" | "error" | "validation" | "event";
  name: string;
  description: string;
};

export type ApiOperationSpec = {
  id: string;
  resourceId: string;
  kind: ApiOperationKind;
  name: string;
  sourceIds: string[];
  description: string;
};

export type PaginationRecommendation = {
  primary: "cursor" | "offset" | "keyset" | "streaming";
  alternatives: Array<"cursor" | "offset" | "keyset" | "streaming">;
  rationale: string;
};

export type VersioningStrategySpec = {
  policy: string;
  compatibilityRules: string[];
  deprecationStrategy: string;
  evolutionStrategy: string;
};

export type SecuritySurfaceSpec = {
  authenticationFlow: string;
  authorizationSurface: string;
  scopes: string[];
  permissions: string[];
  rateLimitingStrategy: string;
  apiProtection: string[];
};

export type EventInterfaceSpec = {
  id: string;
  name: string;
  role: "publisher" | "consumer" | "subscription" | "notification";
  relatedEventIds: string[];
  relatedResourceIds: string[];
  description: string;
};

export type ApiValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "missing_resource"
    | "unused_command"
    | "unused_query"
    | "broken_contract"
    | "invalid_ownership"
    | "circular_integration"
    | "missing_security"
    | "missing_version_strategy"
    | "missing_prerequisite";
  message: string;
  resourceId: string | null;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  explanation: string;
};

export type ApiRoadmapItem = {
  order: number;
  title: string;
  phaseId: string | null;
  phaseName: string | null;
  focus: string;
};

export type ApiArchitecturePackage = {
  overview: string;
  resourceGraphMermaid: string;
  commandFlowMermaid: string;
  queryFlowMermaid: string;
  consumerFlowMermaid: string;
  integrationDiagramMermaid: string;
  dependencyGraphMermaid: string;
  pagination: PaginationRecommendation;
  versioning: VersioningStrategySpec;
  security: SecuritySurfaceSpec;
};

export type ApiPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ApiPackageStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  backendPackageId: string | null;
  backendPackageVersion: number | null;
  databasePackageId: string | null;
  databasePackageVersion: number | null;
  domainModelId: string;
  domainModelVersion: number;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  resources: ApiResourceSpec[];
  operations: ApiOperationSpec[];
  contracts: ApiContractSpec[];
  events: EventInterfaceSpec[];
  architecture: ApiArchitecturePackage;
  readiness: { overall: number; dimensions: ReadinessDimension[] };
  roadmap: ApiRoadmapItem[];
  validation: ApiValidationIssue[];
  cycles: string[][];
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ApiPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: {
    requirements: boolean;
    useCases: boolean;
    domainModel: boolean;
    engineering: boolean;
    ctoReview: boolean;
    buildPlan: boolean;
    backendPackage: boolean;
    databasePackage: boolean;
    uag: boolean;
  };
  blockingIssues: string[];
  current: ApiPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ApiPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ApiPackageInputs = {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload;
  databasePackage: DatabasePackagePayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
