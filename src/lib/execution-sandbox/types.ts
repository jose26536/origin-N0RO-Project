import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type SandboxStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type CheckResult = "PASS" | "FAIL" | "WARN" | "SKIP";

export type VerificationCheck = {
  id: string;
  category: string;
  name: string;
  result: CheckResult;
  detail: string;
  auditableRef: string;
};

export type SuiteResult = {
  id: string;
  name: string;
  result: CheckResult;
  checks: VerificationCheck[];
  summary: string;
};

export type SandboxGate = {
  overall: CheckResult;
  githubUnlocked: boolean;
  sprintApprovable: boolean;
  blockingFailures: string[];
  reason: string;
};

export type SandboxFeedback = {
  id: string;
  from: "sandbox";
  to: "cursor" | "claude" | "qa" | "supervisor";
  issue: string;
  requiredFix: string;
  autoLoop: boolean;
  at: string;
};

export type WorkerQualityScore = {
  workerId: string;
  name: string;
  successRate: number;
  recoveryRate: number;
  averageTimeMinutes: number;
  bugDensity: number;
  reworkCount: number;
  architectureAccuracy: number;
  reviewAccuracy: number;
  trustScore: number;
  sampleSize: number;
};

export type TrustStore = {
  version: number;
  scores: WorkerQualityScore[];
  routingPreferences: Array<{
    id: string;
    rule: string;
    preferredWorker: string;
    trustFloor: number;
  }>;
  updatedAt: string;
};

export type AiDiffFinding = {
  id: string;
  pathOrModule: string;
  severity: "high" | "medium" | "low";
  unrelated: boolean;
  detail: string;
};

export type ReplayFrame = {
  id: string;
  at: string;
  clockLabel: string;
  actor: string;
  action: string;
  detail: string;
};

export type SandboxTimelineEntry = {
  id: string;
  at: string;
  clockLabel: string;
  stage: string;
  result: CheckResult | "INFO";
  detail: string;
};

export type SandboxSnapshot = {
  sprintId: string | null;
  sprintName: string | null;
  isolated: true;
  gate: SandboxGate;
  suites: {
    build: SuiteResult;
    architecture: SuiteResult;
    coverage: SuiteResult;
    packages: SuiteResult;
    security: SuiteResult;
    performance: SuiteResult;
    aiDecision: SuiteResult;
    aiDiff: SuiteResult;
  };
  feedback: SandboxFeedback[];
  workerScores: WorkerQualityScore[];
  trust: TrustStore;
  supervisorRouting: Array<{
    id: string;
    decision: string;
    basedOnTrust: number;
    workerId: string;
  }>;
  replay: {
    sprintId: string | null;
    frames: ReplayFrame[];
    reconstructable: boolean;
  };
  timeline: SandboxTimelineEntry[];
  auditTrail: Array<{
    id: string;
    at: string;
    checkId: string;
    result: CheckResult;
    detail: string;
  }>;
  evolution: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
  moduleFingerprint: Array<{
    id: string;
    name: string;
    purpose: string;
    dependencies: string[];
  }>;
};

export type SandboxPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: SandboxStatus;
  projectSpecificationId: string | null;
  projectSpecificationVersion: number | null;
  snapshot: SandboxSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type SandboxOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: SandboxPayload | null;
  trustStats: {
    version: number;
    workerCount: number;
    avgTrust: number;
  };
  history: Array<{
    id: string;
    version: number;
    status: SandboxStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type SandboxInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  buildPlan: BuildPlanPayload | null;
  engineeringSession: EngineeringSessionPayload | null;
  requirements: RequirementsPackagePayload | null;
  useCases: UseCasesPackagePayload | null;
  domainModel: DomainModelPackagePayload | null;
  backendPackage: BackendPackagePayload | null;
  databasePackage: DatabasePackagePayload | null;
  apiPackage: ApiPackagePayload | null;
  frontendPackage: FrontendPackagePayload | null;
  qaPackage: QaPackagePayload | null;
  cursorPackage: CursorPackagePayload | null;
  claudePackage: ClaudePackagePayload | null;
  githubPackage: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
  controlCenter: ControlCenterPayload | null;
  executionOs: ExecutionOsPayload | null;
  knowledgeGraph: KnowledgeGraphPayload | null;
  previousSandbox: SandboxPayload | null;
  trustStore: TrustStore;
  uagSessionId: string;
  uagSessionVersion: number;
};
