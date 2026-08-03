export type GenerationSessionStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type GeneratorRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "cancelled";

export type GeneratorId =
  | "backend"
  | "database"
  | "api"
  | "frontend"
  | "qa"
  | "documentation"
  | "cursor"
  | "claude"
  | "github";

export type ArtifactStatus =
  | "pending"
  | "ready"
  | "stale"
  | "failed"
  | "archived";

export type ArtifactType =
  | "manifest"
  | "stub"
  | "package_meta"
  | "validation_report"
  | "kernel_marker";

export type GeneratorDefinition = {
  id: GeneratorId;
  version: string;
  label: string;
  dependencies: GeneratorId[];
  supportedArtifacts: ArtifactType[];
  status: "registered" | "ready" | "disabled";
};

export type GeneratorResult = {
  generatorId: GeneratorId;
  status: GeneratorRunStatus;
  artifacts: ArtifactRecord[];
  warnings: string[];
  errors: string[];
  durationMs: number;
  cacheHit: boolean;
};

export type ArtifactRecord = {
  id: string;
  type: ArtifactType;
  generatorId: GeneratorId;
  version: number;
  dependencies: string[];
  status: ArtifactStatus;
  checksum: string;
  payloadRef: string;
  createdAt: string;
  updatedAt: string;
  history: Array<{ action: string; note: string; createdAt: string }>;
};

export type GeneratorNodeState = {
  generatorId: GeneratorId;
  status: GeneratorRunStatus;
  attempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
  artifactIds: string[];
  cacheHit: boolean;
};

export type ExecutionGraphNode = {
  id: GeneratorId;
  dependsOn: GeneratorId[];
};

export type ExecutionGraphEdge = {
  id: string;
  from: GeneratorId;
  to: GeneratorId;
};

export type ParallelExecutionGroup = {
  id: string;
  generators: GeneratorId[];
};

export type ProgressSnapshot = {
  overallPercent: number;
  generatorPercent: Record<GeneratorId, number>;
  phasePercent: number;
  criticalPathPercent: number;
  estimatedRemainingMs: number;
  completedCount: number;
  totalCount: number;
};

export type CacheEntry = {
  checksum: string;
  generatorId: GeneratorId;
  artifactIds: string[];
  createdAt: string;
};

export type AuditEntry = {
  id: string;
  action:
    | "started"
    | "finished"
    | "retry"
    | "resume"
    | "rollback"
    | "abort"
    | "cached"
    | "validated"
    | "commented"
    | "transitioned";
  generatorId: GeneratorId | null;
  durationMs: number | null;
  inputVersion: string;
  outputVersion: string;
  errors: string[];
  warnings: string[];
  actor: string;
  createdAt: string;
};

export type ValidationIssue = {
  id: string;
  type:
    | "missing_artifact"
    | "duplicate_artifact"
    | "invalid_dependency"
    | "cyclic_dependency"
    | "missing_prerequisite"
    | "generator_mismatch";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type ProductGenerationSessionPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: GenerationSessionStatus;
  buildPlanId: string;
  buildPlanVersion: number;
  contextChecksum: string;
  registry: GeneratorDefinition[];
  executionGraph: {
    nodes: ExecutionGraphNode[];
    edges: ExecutionGraphEdge[];
    parallelGroups: ParallelExecutionGroup[];
    criticalPath: GeneratorId[];
  };
  nodes: GeneratorNodeState[];
  artifacts: ArtifactRecord[];
  cache: CacheEntry[];
  progress: ProgressSnapshot;
  validation: ValidationIssue[];
  audit: AuditEntry[];
  comments: Array<{ id: string; body: string; createdAt: string }>;
  history: Array<{
    id: string;
    action: string;
    note: string;
    createdAt: string;
  }>;
  retryPolicy: {
    maxAttempts: number;
    backoffMs: number;
  };
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ProductGeneratorOverview = {
  projectId: string;
  startupName: string;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  buildPlanStatus: string | null;
  current: ProductGenerationSessionPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: GenerationSessionStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
