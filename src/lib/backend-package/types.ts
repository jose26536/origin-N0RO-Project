import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { UniversalArtifact, ExportPackage } from "@/lib/universal-artifact-generator";

export type BackendPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ModuleKind = "core" | "feature" | "shared" | "infrastructure";

export type BackendModuleSpec = {
  id: string;
  name: string;
  kind: ModuleKind;
  purpose: string;
  responsibilities: string[];
  ownedEntities: string[];
  businessRules: string[];
  commands: string[];
  queries: string[];
  events: string[];
  useCases: string[];
  requirements: string[];
  dependencies: string[];
  publicInterfaces: string[];
  privateInterfaces: string[];
  complexity: number;
  priority: "critical" | "high" | "medium" | "low";
  implementationOrder: number;
  risk: "high" | "medium" | "low";
  boundedContextId: string;
};

export type ModuleDependencyEdge = {
  id: string;
  fromModuleId: string;
  toModuleId: string;
  reason: string;
};

export type LayerCheck = {
  layer:
    | "application"
    | "domain"
    | "infrastructure"
    | "interface"
    | "shared"
    | "support";
  present: boolean;
  notes: string;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  explanation: string;
};

export type BackendValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "missing_module"
    | "unused_module"
    | "circular_dependency"
    | "missing_business_rule"
    | "missing_entity"
    | "missing_event"
    | "missing_command"
    | "missing_query"
    | "missing_interface"
    | "invalid_module_ownership"
    | "missing_prerequisite";
  message: string;
  moduleId: string | null;
};

export type BackendArchitecturePackage = {
  overview: string;
  layerDiagramMermaid: string;
  dependencyGraphMermaid: string;
  communicationFlowMermaid: string;
  moduleBoundaries: string[];
  layers: LayerCheck[];
};

export type BackendRoadmapItem = {
  order: number;
  moduleId: string;
  moduleName: string;
  phaseId: string | null;
  phaseName: string | null;
  storyHint: string;
  risk: BackendModuleSpec["risk"];
};

export type BackendPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: BackendPackageStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  domainModelId: string;
  domainModelVersion: number;
  modules: BackendModuleSpec[];
  edges: ModuleDependencyEdge[];
  cycles: string[][];
  architecture: BackendArchitecturePackage;
  readiness: {
    overall: number;
    dimensions: ReadinessDimension[];
  };
  roadmap: BackendRoadmapItem[];
  validation: BackendValidationIssue[];
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type BackendPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: {
    requirements: boolean;
    useCases: boolean;
    domainModel: boolean;
    engineering: boolean;
    ctoReview: boolean;
    buildPlan: boolean;
    uag: boolean;
  };
  blockingIssues: string[];
  current: BackendPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: BackendPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type BackendPackageInputs = {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
