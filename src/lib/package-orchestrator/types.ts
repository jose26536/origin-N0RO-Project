import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";

export type OrchestratorPackageId =
  | "cursor"
  | "claude"
  | "github"
  | "qa"
  | "production"
  | "documentation"
  | (string & {});

export type PackageRunStatus =
  | "pending"
  | "waiting"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "cancelled";

export type OrchestratorSessionStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type PackageDefinition = {
  id: OrchestratorPackageId;
  name: string;
  version: string;
  dependsOn: OrchestratorPackageId[];
  produces: string[];
  consumes: string[];
  priority: number;
  estimatedDurationMinutes: number;
  canRunInParallel: boolean;
  verification: string[];
  /** Spec change kinds that invalidate this package */
  invalidatesOn: Array<
    | "modules"
    | "architecture"
    | "roadmap"
    | "folderStructure"
    | "overview"
    | "any"
  >;
};

export type ArtifactBusEntry = {
  id: string;
  packageId: OrchestratorPackageId;
  kind: string;
  version: number;
  checksum: string;
  paths: string[];
  createdAt: string;
  verified: boolean;
};

export type PackageCheckpoint = {
  packageId: OrchestratorPackageId;
  status: PackageRunStatus;
  attempt: number;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  artifactIds: string[];
  error: string | null;
  log: string[];
};

export type ExecutionWave = {
  id: string;
  order: number;
  packageIds: OrchestratorPackageId[];
};

export type SpecChangeSet = {
  previousChecksum: string | null;
  currentChecksum: string;
  changed: Array<
    "modules" | "architecture" | "roadmap" | "folderStructure" | "overview"
  >;
};

export type OrchestratorPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: OrchestratorSessionStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  specChecksum: string;
  graph: {
    nodes: OrchestratorPackageId[];
    edges: Array<{ from: OrchestratorPackageId; to: OrchestratorPackageId }>;
    cycles: string[][];
    waves: ExecutionWave[];
  };
  checkpoints: PackageCheckpoint[];
  artifactBus: ArtifactBusEntry[];
  changeSet: SpecChangeSet;
  packagesToRun: OrchestratorPackageId[];
  packagesSkipped: OrchestratorPackageId[];
  recoveryPoint: {
    lastSuccessfulPackageId: OrchestratorPackageId | null;
    resumeFrom: OrchestratorPackageId | null;
  };
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  failures: Array<{
    id: string;
    packageId: OrchestratorPackageId;
    message: string;
    createdAt: string;
  }>;
  retries: Array<{
    id: string;
    packageId: OrchestratorPackageId;
    attempt: number;
    createdAt: string;
  }>;
  progressPercent: number;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type OrchestratorOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  registry: PackageDefinition[];
  current: OrchestratorPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: OrchestratorSessionStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type OrchestratorInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  uagSessionId: string;
  uagSessionVersion: number;
  previous?: OrchestratorPayload | null;
};

export type PackageHandlerContext = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  artifactBus: ArtifactBusEntry[];
};

export type PackageHandlerResult = {
  ok: boolean;
  kind: string;
  paths: string[];
  checksum: string;
  log: string[];
  error?: string;
};

export type PackageHandler = (
  ctx: PackageHandlerContext,
) => PackageHandlerResult;
