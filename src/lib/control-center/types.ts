import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ControlCenterStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type WorkerId = "cursor" | "claude" | "github" | "qa";

export type WorkerStatus =
  | "idle"
  | "working"
  | "waiting"
  | "blocked"
  | "finished";

export type SprintExecStatus =
  | "pending"
  | "running"
  | "blocked"
  | "waiting"
  | "completed"
  | "failed";

export type FileActivityKind =
  | "modified"
  | "created"
  | "deleted"
  | "pending_review"
  | "rejected"
  | "approved";

export type TreeNodeStatus =
  | "completed"
  | "working"
  | "waiting"
  | "blocked"
  | "pending";

export type SprintMonitorEntry = {
  id: string;
  name: string;
  status: SprintExecStatus;
  percent: number;
  files: number;
  tests: string;
  dependencies: string[];
  blockedBy: string | null;
  layer: string;
};

export type AiWorker = {
  id: WorkerId;
  name: string;
  status: WorkerStatus;
  currentTask: string | null;
  packageVersion: number | null;
  packageStatus: string | null;
  outdated: boolean;
  canAct: boolean;
  gateReason: string;
};

export type DependencyBlock = {
  id: string;
  sprintId: string;
  sprintName: string;
  waitingOn: string;
  upstreamPercent: number;
  etaMinutes: number | null;
  chain: string[];
};

export type FileActivityEntry = {
  id: string;
  path: string;
  kind: FileActivityKind;
  sprintId: string | null;
  workerId: WorkerId | null;
  note: string;
};

export type LiveTreeNode = {
  id: string;
  name: string;
  layer: string;
  status: TreeNodeStatus;
  percent: number;
  children: string[];
};

export type TimelineEvent = {
  id: string;
  at: string;
  actor: WorkerId | "system" | "orchestrator";
  action: string;
  detail: string;
};

export type LayerReadiness = {
  id: string;
  label: string;
  percent: number;
};

export type RecoverySnapshot = {
  lastSprintId: string | null;
  lastSprintName: string | null;
  lastFile: string | null;
  lastCommitHint: string | null;
  remainingTaskIds: string[];
  nextAction: string;
  resumeInstructions: string[];
};

export type BusMessage = {
  id: string;
  from: WorkerId | "orchestrator";
  to: WorkerId | "broadcast";
  kind: string;
  payloadSummary: string;
  at: string;
};

export type RiskItem = {
  id: string;
  severity: "high" | "medium" | "low";
  area: string;
  title: string;
  detail: string;
};

export type MvpProgress = {
  overallPercent: number;
  remainingSprints: number;
  remainingTasks: number;
  blockers: string[];
  answer: string;
};

export type ControlCenterSnapshot = {
  sprintMonitor: SprintMonitorEntry[];
  workers: AiWorker[];
  dependencyBlocks: DependencyBlock[];
  fileActivity: FileActivityEntry[];
  liveTree: LiveTreeNode[];
  timeline: TimelineEvent[];
  readiness: {
    layers: LayerReadiness[];
    overall: number;
  };
  recovery: RecoverySnapshot;
  communicationBus: BusMessage[];
  risks: RiskItem[];
  mvp: MvpProgress;
  gates: {
    canClaudeReview: boolean;
    canCursorContinue: boolean;
    canGitHubCreatePr: boolean;
    reasons: {
      claude: string;
      cursor: string;
      github: string;
    };
  };
};

export type ControlCenterPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ControlCenterStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  sourceVersions: {
    cursor: number | null;
    claude: number | null;
    github: number | null;
    orchestrator: number | null;
  };
  snapshot: ControlCenterSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ControlCenterOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: ControlCenterPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ControlCenterStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ControlCenterInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  cursorPackage: CursorPackagePayload | null;
  claudePackage: ClaudePackagePayload | null;
  githubPackage: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
  uagSessionId: string;
  uagSessionVersion: number;
};
