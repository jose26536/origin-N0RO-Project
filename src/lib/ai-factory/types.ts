import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type { BuildAgentPayload } from "@/lib/build-agent";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type AiFactoryStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type FactoryWorkerId = "cursor" | "claude" | "qa" | "github";

export type WorkerPhaseStatus =
  | "idle"
  | "active"
  | "review"
  | "blocked"
  | "done"
  | "failed";

export type ValidationKind = "lint" | "build" | "test" | "architecture";

export type ValidationResult = "PASS" | "FAIL" | "SKIP";

export type LiveValidationCheck = {
  id: string;
  filePath: string;
  sprintId: string;
  kind: ValidationKind;
  result: ValidationResult;
  detail: string;
  at: string;
};

export type FactoryWorker = {
  id: FactoryWorkerId;
  name: string;
  status: WorkerPhaseStatus;
  currentSprintId: string | null;
  currentTaskId: string | null;
  currentFile: string | null;
  reviewStatus: "pending" | "approved" | "rejected" | "n/a";
  utilizationPercent: number;
};

export type WorkspaceState = {
  currentSprintId: string | null;
  currentSprintName: string | null;
  currentFile: string | null;
  currentTaskId: string | null;
  currentTaskTitle: string | null;
  workerId: FactoryWorkerId | null;
  reviewStatus: "pending" | "approved" | "rejected" | "n/a";
  checkpointId: string | null;
  validationSummary: string;
  estimatedCompletionPercent: number;
  completedTaskIds: string[];
  blockedTaskIds: string[];
  activeFiles: string[];
};

export type LiveSprintProgress = {
  sprintId: string;
  sprintName: string;
  order: number;
  status: "pending" | "active" | "done" | "blocked";
  progressPercent: number;
  objective: string;
  autoStarted: boolean;
  completedTaskIds: string[];
  remainingTaskIds: string[];
  nextSprintId: string | null;
};

export type FactoryCheckpoint = {
  id: string;
  sprintId: string;
  taskId: string | null;
  filePath: string | null;
  workerId: FactoryWorkerId;
  label: string;
  at: string;
};

export type RecoveryState = {
  resumable: true;
  lastSprintId: string | null;
  lastTaskId: string | null;
  lastFile: string | null;
  lastCheckpointId: string | null;
  lastWorkerId: FactoryWorkerId | null;
  resumeInstructions: string[];
};

export type WorkspaceDiff = {
  labelYesterday: string;
  labelToday: string;
  filesAdded: string[];
  filesChanged: string[];
  testsAdded: string[];
  coverageDeltaPercent: number;
  risk: "low" | "medium" | "high";
  notes: string[];
};

export type CoachingHint = {
  id: string;
  severity: "info" | "warn" | "critical";
  title: string;
  detail: string;
  action: string;
  source: "knowledge_graph" | "sandbox" | "runtime";
};

export type ProductivityAnalytics = {
  aiVelocityTasksPerSprint: number;
  sprintVelocityPercent: number;
  averageFixes: number;
  retries: number;
  qualityScore: number;
  aiUtilizationPercent: number;
  workerEfficiency: Array<{
    workerId: FactoryWorkerId;
    efficiencyPercent: number;
    tasksHandled: number;
  }>;
};

export type AgentPipelineStep = {
  id: string;
  workerId: FactoryWorkerId;
  sprintId: string;
  status: WorkerPhaseStatus;
  detail: string;
  startedAt: string;
  finishedAt: string | null;
};

export type RuntimeTimelineEntry = {
  id: string;
  at: string;
  kind:
    | "launch"
    | "sprint_start"
    | "sprint_done"
    | "auto_progress"
    | "validation"
    | "recovery"
    | "coaching"
    | "agent";
  detail: string;
};

export type AiFactorySnapshot = {
  launched: true;
  continuous: true;
  noArchitectureChanges: true;
  workspaceOnly: true;
  runtime: {
    currentWorker: FactoryWorkerId | null;
    completedTasks: string[];
    blockedTasks: string[];
    checkpoints: FactoryCheckpoint[];
    activeFiles: string[];
  };
  workspaceState: WorkspaceState;
  liveSprints: LiveSprintProgress[];
  workers: FactoryWorker[];
  pipeline: AgentPipelineStep[];
  liveValidation: LiveValidationCheck[];
  recovery: RecoveryState;
  diff: WorkspaceDiff;
  coaching: CoachingHint[];
  analytics: ProductivityAnalytics;
  timeline: RuntimeTimelineEntry[];
  gate: {
    executable: boolean;
    autoProgression: boolean;
    liveValidation: boolean;
    recoveryReady: boolean;
    reason: string;
  };
};

export type AiFactoryPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: AiFactoryStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  cursorPackageId: string | null;
  cursorPackageVersion: number | null;
  snapshot: AiFactorySnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type AiFactoryOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  softWarnings: string[];
  current: AiFactoryPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: AiFactoryStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type AiFactoryInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  cursorPackage: CursorPackagePayload;
  claudePackage?: ClaudePackagePayload | null;
  qaPackage?: QaPackagePayload | null;
  githubPackage?: GitHubPackagePayload | null;
  knowledgeGraph?: KnowledgeGraphPayload | null;
  sandbox?: SandboxPayload | null;
  buildAgent?: BuildAgentPayload | null;
  executionOs?: ExecutionOsPayload | null;
  previous?: AiFactoryPayload | null;
  uagSessionId: string;
  uagSessionVersion: number;
};
