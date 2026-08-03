/** Read-only Live OS projection — composed from stored session data only. */

export type LifecycleStageId =
  | "created"
  | "blueprint"
  | "requirements"
  | "domain"
  | "engineering"
  | "implementation"
  | "production";

export type LifecycleStage = {
  id: LifecycleStageId;
  label: string;
  done: boolean;
  active: boolean;
  statusLabel: string;
  hrefMode: string | null;
};

export type LiveWorkerSource = "control_center" | "execution_os" | "ai_factory";

export type LiveWorker = {
  id: string;
  name: string;
  source: LiveWorkerSource;
  status: string;
  currentTask: string | null;
  currentModule: string | null;
  elapsedMs: number | null;
  lastCompletedAction: string | null;
  queuePosition: number | null;
  dependencies: string[];
  expectedNext: string | null;
  canAct: boolean | null;
  lastAt: string | null;
};

export type ActivityCategory =
  | "blueprint"
  | "requirements"
  | "engineering"
  | "ai_message"
  | "package"
  | "implementation"
  | "production"
  | "knowledge"
  | "recovery"
  | "validation"
  | "system";

export type ActivityEvent = {
  id: string;
  at: string;
  category: ActivityCategory;
  title: string;
  detail: string;
  actor: string;
  source: string;
  hrefMode: string | null;
};

export type NotificationItem = {
  id: string;
  at: string;
  title: string;
  detail: string;
  tone: "neutral" | "ok" | "warn" | "bad" | "live";
  hrefMode: string | null;
  readHint: boolean;
};

export type ConversationMessage = {
  id: string;
  at: string;
  from: string;
  to: string;
  type: string;
  payload: string;
  sprintName: string | null;
  searchableText: string;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  note: string;
};

export type SearchHitKind =
  | "project"
  | "entity"
  | "requirement"
  | "use_case"
  | "module"
  | "worker"
  | "message"
  | "knowledge"
  | "package"
  | "activity";

export type LiveSearchHit = {
  id: string;
  kind: SearchHitKind;
  label: string;
  snippet: string;
  hrefMode: string | null;
};

export type ModulePulse = {
  id: string;
  label: string;
  status: string | null;
  version: number | null;
  blocking: string[];
  hrefMode: string;
};

export type SystemHealth = {
  label: string;
  tone: "ok" | "warn" | "bad" | "live" | "neutral";
};

export type LiveOsOverview = {
  projectId: string;
  startupName: string;
  projectStatus: string;
  fetchedAt: string;
  lifecycle: LifecycleStage[];
  nextAction: string;
  nextActionMode: string | null;
  blockers: string[];
  currentSprint: string | null;
  currentExecution: string | null;
  recoveryState: string | null;
  validationSummary: string | null;
  productionReady: boolean | null;
  productionScore: number | null;
  readiness: ReadinessDimension[];
  workers: LiveWorker[];
  workersOnline: number;
  projectsRunning: number;
  queueLength: number;
  systemHealth: SystemHealth;
  activity: ActivityEvent[];
  notifications: NotificationItem[];
  conversations: ConversationMessage[];
  modules: ModulePulse[];
  searchIndex: LiveSearchHit[];
  knowledge: {
    nodeCount: number;
    edgeCount: number;
    patternCount: number;
    projectCount: number;
    patterns: Array<{
      id: string;
      name: string;
      category: string;
      occurrences: number;
      successRate: number | null;
      recommendation: string;
    }>;
    connectedProjects: string[];
    reusableModules: Array<{ id: string; label: string; tags: string[] }>;
  };
  replay: ActivityEvent[];
};
