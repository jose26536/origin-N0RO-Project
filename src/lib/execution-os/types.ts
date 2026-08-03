import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ExecutionOsStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

/** Autonomous worker identities — includes specialized review workers. */
export type ExecWorkerId =
  | "supervisor"
  | "cursor"
  | "claude"
  | "qa"
  | "github"
  | "performance"
  | "security"
  | "api";

export type ExecWorkerState =
  | "idle"
  | "running"
  | "waiting"
  | "review"
  | "blocked"
  | "recovering"
  | "completed"
  | "failed";

export type AgentMessageType =
  | "Review Request"
  | "Review Complete"
  | "Failure"
  | "Approved"
  | "Assign"
  | "Delegate"
  | "Negotiate"
  | "Recover"
  | "Advance"
  | "Notify"
  | "Block"
  | "Resume";

export type AgentMessage = {
  id: string;
  from: ExecWorkerId;
  to: ExecWorkerId | "broadcast";
  type: AgentMessageType;
  payload: string;
  sprintId: string | null;
  sprintName: string | null;
  searchableText: string;
  at: string;
  correlatedDecisionId: string | null;
};

export type SupervisorDecisionKind =
  | "schedule"
  | "delegate"
  | "recover"
  | "negotiate"
  | "optimize"
  | "advance"
  | "block";

export type SupervisorDecision = {
  id: string;
  kind: SupervisorDecisionKind;
  summary: string;
  rationale: string;
  targetWorker: ExecWorkerId | null;
  sprintId: string | null;
  approved: boolean;
  at: string;
};

export type AutonomousWorker = {
  id: ExecWorkerId;
  name: string;
  role: string;
  state: ExecWorkerState;
  currentTask: string | null;
  responsibility: string;
  waitingOn: string | null;
  canActAutonomously: boolean;
  lastMessageAt: string | null;
};

export type RecoveryCheckpoint = {
  id: string;
  workerId: ExecWorkerId;
  lastFile: string | null;
  lastArtifact: string | null;
  lastPackage: string | null;
  lastTest: string | null;
  lastSprintId: string | null;
  lastSprintName: string | null;
  remainingTaskIds: string[];
  resumeInstructions: string[];
  canResumeWithoutFullRestart: boolean;
};

export type NegotiationThread = {
  id: string;
  topic: string;
  initiator: ExecWorkerId;
  responder: ExecWorkerId;
  issue: string;
  proposedChange: string;
  supervisorRuling: string;
  scope: "backend_only" | "frontend_only" | "full_sprint" | "security" | "api";
  status: "open" | "approved" | "rejected" | "resolved";
  messages: string[];
  at: string;
};

export type DelegationOrder = {
  id: string;
  reason: string;
  fromWorker: ExecWorkerId;
  toWorker: ExecWorkerId;
  specialty: "performance" | "security" | "api" | "general";
  automatic: boolean;
  status: "queued" | "assigned" | "done";
  at: string;
};

export type ExecutionGraphNode = {
  id: string;
  label: string;
  kind: "phase" | "worker" | "sprint" | "gate";
  state: ExecWorkerState | "pending";
};

export type ExecutionGraphEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
};

export type TimelineEntry = {
  id: string;
  at: string;
  clockLabel: string;
  actor: ExecWorkerId | "system";
  action: string;
  detail: string;
};

export type HeatmapBar = {
  workerId: ExecWorkerId;
  name: string;
  units: number;
  maxUnits: number;
  bar: string;
};

export type CollaborationMetrics = {
  retries: number;
  failures: number;
  recoveries: number;
  idleMinutes: number;
  blockedMinutes: number;
  throughput: number;
  collaborationScore: number;
  notes: string[];
};

export type LearningInsight = {
  id: string;
  title: string;
  detail: string;
  source: "knowledge_graph" | "negotiation" | "recovery" | "metrics";
  prevention: string | null;
};

export type ExecutionOsSnapshot = {
  supervisor: {
    mode: "observe" | "schedule" | "recover" | "delegate" | "optimize";
    summary: string;
    decisions: SupervisorDecision[];
    nextAction: string;
  };
  workers: AutonomousWorker[];
  bus: AgentMessage[];
  negotiations: NegotiationThread[];
  delegations: DelegationOrder[];
  recovery: {
    checkpoints: RecoveryCheckpoint[];
    active: RecoveryCheckpoint | null;
    engineStatus: "idle" | "armed" | "resuming";
  };
  executionGraph: {
    nodes: ExecutionGraphNode[];
    edges: ExecutionGraphEdge[];
    mermaid: string;
  };
  timeline: TimelineEntry[];
  heatmap: HeatmapBar[];
  metrics: CollaborationMetrics;
  insights: LearningInsight[];
  sprintStatus: {
    currentSprintId: string | null;
    currentSprintName: string | null;
    closed: boolean;
    advanceReady: boolean;
  };
  auditTrail: Array<{
    id: string;
    at: string;
    actor: string;
    decision: string;
  }>;
};

export type ExecutionOsPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ExecutionOsStatus;
  projectSpecificationId: string | null;
  projectSpecificationVersion: number | null;
  snapshot: ExecutionOsSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ExecutionOsOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: ExecutionOsPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ExecutionOsStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ExecutionOsInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  buildPlan: BuildPlanPayload | null;
  cursorPackage: CursorPackagePayload | null;
  claudePackage: ClaudePackagePayload | null;
  githubPackage: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
  controlCenter: ControlCenterPayload | null;
  knowledgeGraph: KnowledgeGraphPayload | null;
  uagSessionId: string;
  uagSessionVersion: number;
  messageQuery?: string;
};
