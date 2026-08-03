import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type DatabasePackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type EntityKind =
  | "entity"
  | "aggregate_root"
  | "value_object"
  | "enum";

export type DatabaseEntitySpec = {
  id: string;
  name: string;
  kind: EntityKind;
  purpose: string;
  ownerContextId: string;
  ownerContextName: string;
  dependencies: string[];
  sharedUsage: string[];
  lifecycle: string[];
  businessRuleIds: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  fieldCount: number;
  relationshipIds: string[];
};

export type DatabaseRelationshipSpec = {
  id: string;
  type: string;
  fromEntityId: string;
  toEntityId: string;
  label: string;
  fromOwnerContextId: string | null;
  toOwnerContextId: string | null;
};

export type AggregateSpec = {
  id: string;
  rootEntityId: string;
  rootName: string;
  memberEntityIds: string[];
  ownerContextId: string;
};

export type ReadModelSpec = {
  id: string;
  name: string;
  description: string;
  sourceQueryId: string | null;
  relatedEntityIds: string[];
  kind: "dashboard" | "report" | "notification" | "analytics" | "search" | "query";
};

export type StorageLayerSpec = {
  id: string;
  name: string;
  purpose: string;
  notes: string;
};

export type LifecycleSpec = {
  entityId: string;
  entityName: string;
  stages: string[];
  retention: string;
  audit: string;
};

export type DatabaseValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "missing_entity"
    | "unused_entity"
    | "circular_relation"
    | "invalid_ownership"
    | "missing_read_model"
    | "missing_business_rule"
    | "missing_lifecycle"
    | "broken_ownership"
    | "invalid_relation"
    | "missing_prerequisite";
  message: string;
  entityId: string | null;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  explanation: string;
};

export type DatabaseRoadmapItem = {
  order: number;
  title: string;
  phaseId: string | null;
  phaseName: string | null;
  focus: string;
};

export type DatabaseArchitecturePackage = {
  overview: string;
  entityGraphMermaid: string;
  aggregateGraphMermaid: string;
  ownershipGraphMermaid: string;
  lifecycleDiagramMermaid: string;
  dependencyGraphMermaid: string;
  storageLayers: StorageLayerSpec[];
};

export type DatabasePackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: DatabasePackageStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  backendPackageId: string | null;
  backendPackageVersion: number | null;
  domainModelId: string;
  domainModelVersion: number;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  entities: DatabaseEntitySpec[];
  aggregates: AggregateSpec[];
  valueObjects: DatabaseEntitySpec[];
  relationships: DatabaseRelationshipSpec[];
  readModels: ReadModelSpec[];
  writeModels: Array<{ entityId: string; name: string; commands: string[] }>;
  events: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  commands: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  queries: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  lifecycles: LifecycleSpec[];
  architecture: DatabaseArchitecturePackage;
  readiness: { overall: number; dimensions: ReadinessDimension[] };
  roadmap: DatabaseRoadmapItem[];
  validation: DatabaseValidationIssue[];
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

export type DatabasePackageOverview = {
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
    uag: boolean;
  };
  blockingIssues: string[];
  current: DatabasePackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: DatabasePackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type DatabasePackageInputs = {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
