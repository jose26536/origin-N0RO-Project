import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type BuildAgentStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ModuleProgressStatus =
  | "pending"
  | "planning"
  | "building"
  | "review"
  | "testing"
  | "approved"
  | "completed"
  | "failed"
  | "rolled_back";

export type BuildWorkerId =
  | "cursor-a"
  | "cursor-b"
  | "cursor-c"
  | "cursor-d"
  | "merge"
  | "compile"
  | "supervisor";

export type DiscoveredModule = {
  id: string;
  name: string;
  layer: "backend" | "frontend" | "api" | "database" | "qa";
  sourcePackage: "backend" | "database" | "api" | "frontend" | "qa" | "spec";
  sourceId: string;
  purpose: string;
  dependencies: string[];
  changeToken: string;
};

export type WorkerAssignment = {
  id: string;
  version: number;
  workerId: BuildWorkerId;
  workerName: string;
  moduleId: string;
  moduleName: string;
  status: ModuleProgressStatus;
  parallelGroup: number;
  assignedAt: string;
  completedAt: string | null;
  auditableNote: string;
};

export type DependencyEdge = {
  id: string;
  from: string;
  to: string;
  reason: string;
};

export type IncrementalPlan = {
  changedModuleIds: string[];
  rebuildModuleIds: string[];
  skippedModuleIds: string[];
  reason: string;
};

export type MergeConflict = {
  id: string;
  moduleIds: string[];
  artifactPaths: string[];
  assignedWorkerId: BuildWorkerId;
  status: "open" | "resolved" | "retrying";
  detail: string;
};

export type MergeResult = {
  mergedArtifactCount: number;
  conflicts: MergeConflict[];
  silentMergeForbidden: true;
};

export type CompileReport = {
  id: string;
  afterMergeId: string;
  typescript: "PASS" | "FAIL" | "SKIP";
  build: "PASS" | "FAIL" | "SKIP";
  tests: "PASS" | "FAIL" | "SKIP";
  packageValidation: "PASS" | "FAIL" | "SKIP";
  errors: string[];
  warnings: string[];
  durationMs: number;
  coveragePercent: number;
  at: string;
};

export type BuildCheckpointRecord = {
  id: string;
  moduleId: string;
  moduleName: string;
  workerId: BuildWorkerId;
  files: string[];
  artifactPaths: string[];
  metrics: Record<string, number>;
  validation: "green" | "red";
  timestamp: string;
  resumable: true;
};

export type RollbackEvent = {
  id: string;
  failedModuleId: string;
  restoredCheckpointId: string;
  detail: string;
  at: string;
};

export type ModuleProgress = {
  moduleId: string;
  name: string;
  status: ModuleProgressStatus;
  bar: string;
  percent: number;
};

export type BuildMetrics = {
  compileTimeMs: number;
  buildTimeMs: number;
  testsRun: number;
  coveragePercent: number;
  filesTouched: number;
  modulesTotal: number;
  modulesCompleted: number;
  retries: number;
  mergeConflicts: number;
  rollbackCount: number;
  workerEfficiency: number;
};

export type BuildTimelineEntry = {
  id: string;
  at: string;
  clockLabel: string;
  actor: string;
  action: string;
  detail: string;
};

export type BuildAgentSnapshot = {
  discovery: {
    modules: DiscoveredModule[];
    inventedForbidden: true;
    sourcePackages: string[];
  };
  assignments: WorkerAssignment[];
  dependencyGraph: {
    nodes: Array<{ id: string; label: string; layer: string }>;
    edges: DependencyEdge[];
    mermaid: string;
  };
  incremental: IncrementalPlan;
  executions: Array<{
    id: string;
    moduleId: string;
    workerId: BuildWorkerId;
    status: ModuleProgressStatus;
    startedAt: string;
    finishedAt: string | null;
  }>;
  merge: MergeResult;
  compile: CompileReport[];
  checkpoints: BuildCheckpointRecord[];
  rollbacks: RollbackEvent[];
  progress: {
    modules: ModuleProgress[];
    overallPercent: number;
  };
  metrics: BuildMetrics;
  timeline: BuildTimelineEntry[];
  gate: {
    githubReady: boolean;
    sandboxRequired: boolean;
    reason: string;
  };
  auditTrail: Array<{
    id: string;
    at: string;
    actor: string;
    action: string;
    detail: string;
  }>;
  constraints: {
    noArchitectureDecisions: true;
    noTechnologyDecisions: true;
    noSpecMutation: true;
    executeOnly: true;
  };
};

export type BuildAgentPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: BuildAgentStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  snapshot: BuildAgentSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type BuildAgentOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: BuildAgentPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: BuildAgentStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type BuildAgentInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload | null;
  databasePackage: DatabasePackagePayload | null;
  apiPackage: ApiPackagePayload | null;
  frontendPackage: FrontendPackagePayload | null;
  qaPackage: QaPackagePayload | null;
  executionOs: ExecutionOsPayload | null;
  sandbox: SandboxPayload | null;
  previous: BuildAgentPayload | null;
  changedModuleIds?: string[];
  uagSessionId: string;
  uagSessionVersion: number;
};
