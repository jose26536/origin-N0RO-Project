import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ProjectAssemblyStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type AssembledModule = {
  id: string;
  name: string;
  layer: "backend" | "frontend" | "api" | "database" | "qa";
  sourceId: string;
  purpose: string;
  ownerContextId: string | null;
  dependencies: string[];
};

export type AssemblyDependencyEdge = {
  id: string;
  from: string;
  to: string;
  reason: string;
};

export type ProjectTreeNode = {
  path: string;
  kind: "folder" | "note";
  purpose: string;
};

export type AssemblyValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "missing_package"
    | "broken_dependency"
    | "circular_dependency"
    | "conflicting_ownership"
    | "duplicate_module"
    | "missing_context"
    | "broken_roadmap"
    | "broken_reference";
  message: string;
  ref: string | null;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  explanation: string;
};

export type ProjectSpecification = {
  overview: {
    vision: string;
    businessScope: string;
    systemScope: string;
    objectives: string[];
  };
  architecture: {
    summary: string;
    layers: Array<{ id: string; name: string; responsibilities: string[] }>;
    mermaid: string;
  };
  modules: AssembledModule[];
  dependencies: {
    edges: AssemblyDependencyEdge[];
    cycles: string[][];
    mermaid: string;
  };
  roadmap: Array<{
    order: number;
    phaseId: string;
    phaseName: string;
    packages: string[];
  }>;
  folderStructure: ProjectTreeNode[];
  validation: AssemblyValidationIssue[];
  readiness: { overall: number; dimensions: ReadinessDimension[] };
};

export type ProjectAssemblyPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ProjectAssemblyStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  packageVersions: {
    requirements: number;
    useCases: number;
    domainModel: number;
    engineering: number;
    buildPlan: number;
    backend: number;
    database: number;
    api: number;
    frontend: number;
    qa: number;
  };
  specification: ProjectSpecification;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ProjectAssemblyOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: ProjectAssemblyPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ProjectAssemblyStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ProjectAssemblyInputs = {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload;
  databasePackage: DatabasePackagePayload;
  apiPackage: ApiPackagePayload;
  frontendPackage: FrontendPackagePayload;
  qaPackage: QaPackagePayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
