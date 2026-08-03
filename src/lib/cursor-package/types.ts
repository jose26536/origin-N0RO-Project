import type {
  ProjectAssemblyPayload,
  ProjectSpecification,
} from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BuildAgentPayload } from "@/lib/build-agent";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type CursorPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type CursorTask = {
  id: string;
  title: string;
  description: string;
  plannedPaths: string[];
  acceptanceCriteria: string[];
  status: "pending" | "done";
};

export type SprintContextPack = {
  alreadyFinished: string[];
  currentSprint: string;
  blockedTasks: string[];
  futureTasks: string[];
  dependencies: string[];
  filesAlreadyCreated: string[];
  filesStillMissing: string[];
  validationChecklist: string[];
};

export type SprintVerificationPack = {
  npmInstall: string;
  lint: string;
  build: string;
  test: string;
  expectedOutput: string[];
  knownRisks: string[];
  definitionOfDone: string[];
};

export type CursorSprint = {
  id: string;
  order: number;
  name: string;
  focus: string;
  objective: string;
  context: string;
  milestoneId: string;
  milestoneName: string;
  epicId: string;
  epicName: string;
  layer:
    | "foundation"
    | "database"
    | "backend"
    | "api"
    | "frontend"
    | "qa"
    | "docs";
  moduleIds: string[];
  affectedModules: string[];
  dependsOn: string[];
  produces: string[];
  blocks: string[];
  nextSprintId: string | null;
  tasks: CursorTask[];
  files: string[];
  acceptance: string[];
  verification: SprintVerificationPack;
  contextPack: SprintContextPack;
  validation: {
    npmInstall: string;
    lint: string;
    tests: string;
    build: string;
  };
  reviewChecklist: {
    beforeMerge: string[];
    afterMerge: string[];
    regression: string[];
    performance: string[];
    security: string[];
    documentation: string[];
  };
  changeToken: string;
};

export type CursorMilestone = {
  id: string;
  order: number;
  name: string;
  phaseId: string | null;
  sprintIds: string[];
};

export type CursorEpic = {
  id: string;
  name: string;
  milestoneId: string;
  moduleIds: string[];
  sprintIds: string[];
};

export type SprintDependencyEdge = {
  id: string;
  from: string;
  to: string;
  reason: string;
};

export type ProgressMarker = {
  percent: number;
  label: string;
  completedSprintIds: string[];
  currentSprintId: string | null;
  remainingSprintIds: string[];
};

export type RecoveryState = {
  currentSprintId: string | null;
  completedTaskIds: string[];
  remainingTaskIds: string[];
  resumeInstructions: string[];
  lastFile: string | null;
  lastSprintId: string | null;
};

export type CodingStandardsDoc = {
  naming: string[];
  folderStructure: string[];
  architecture: string[];
  patterns: string[];
  testing: string[];
  security: string[];
  performance: string[];
  documentation: string[];
  gitConventions: string[];
};

export type CursorMemoryFile = {
  path: string;
  purpose: string;
  body: string;
};

export type AiMemoryPack = {
  previousMistakes: string[];
  qaFeedback: string[];
  claudeFeedback: string[];
  knowledgeGraphHints: string[];
  architectureRules: string[];
};

export type CursorRulesPack = {
  neverTouch: string[];
  neverModify: string[];
  onlyWorkInsideSprint: string | null;
  runTestsBeforeFinishing: true;
  doNotInventFiles: true;
  respectBuildPlan: true;
  rules: string[];
};

export type IncrementalWorkspacePlan = {
  fullRebuild: boolean;
  regeneratedSprintIds: string[];
  skippedSprintIds: string[];
  reason: string;
};

export type WorkspaceManifests = {
  workspace: Record<string, unknown>;
  modules: Record<string, unknown>;
  dependencies: Record<string, unknown>;
  tasks: Record<string, unknown>;
  validation: Record<string, unknown>;
  memory: Record<string, unknown>;
  taskIndex: Record<string, unknown>;
  checkpoints: Record<string, unknown>;
};

export type CursorPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: CursorPackageStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  milestones: CursorMilestone[];
  epics: CursorEpic[];
  sprints: CursorSprint[];
  dependencies: SprintDependencyEdge[];
  codingStandards: CodingStandardsDoc;
  progress: ProgressMarker[];
  recovery: RecoveryState;
  memoryFiles: CursorMemoryFile[];
  aiMemory: AiMemoryPack;
  cursorRules: CursorRulesPack;
  incremental: IncrementalWorkspacePlan;
  manifests: WorkspaceManifests;
  taskGraphMermaid: string;
  verification: {
    verificationChecklist: string[];
    definitionOfDone: string[];
    deploymentChecklist: string[];
    rollbackChecklist: string[];
  };
  validation: Array<{
    id: string;
    severity: "error" | "warning";
    type: string;
    message: string;
  }>;
  readiness: { overall: number; explanation: string };
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type CursorPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  softWarnings: string[];
  current: CursorPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: CursorPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type CursorPackageInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  uagSessionId: string;
  uagSessionVersion: number;
  buildPlan?: BuildPlanPayload | null;
  buildAgent?: BuildAgentPayload | null;
  executionOs?: ExecutionOsPayload | null;
  sandbox?: SandboxPayload | null;
  knowledgeGraph?: KnowledgeGraphPayload | null;
  claudePackage?: ClaudePackagePayload | null;
  previous?: CursorPackagePayload | null;
  changedModuleIds?: string[];
};

export type SpecSlice = {
  specification: ProjectSpecification;
  startupName: string;
  version: number;
};
