/** Engineering Brain Core — infrastructure types only. No technology decisions. */

import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type {
  PerformanceArchitectureDecision,
  ScalabilityArchitectureDecision,
} from "../performance-architect/types";
import type { CtoReviewDecision } from "../cto-review/types";

export type PackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "superseded"
  | "archived";

export type DecisionStatus = PackageStatus;

export type ArchitectId =
  | "software"
  | "backend"
  | "frontend"
  | "database"
  | "api"
  | "security"
  | "performance"
  | "scalability"
  | "devops"
  | "qa"
  | "cost"
  | "cto";

export type ArchitectRegistryStatus = "enabled" | "disabled";

export type ArchitectDefinition = {
  id: ArchitectId;
  label: string;
  role: string;
  enabled: boolean;
  order: number;
  dependencies: ArchitectId[];
  status: ArchitectRegistryStatus;
};

export type DecisionSource = {
  kind: "domain_model" | "requirement" | "use_case" | "entity" | "session";
  ref: string;
};

/** Generic decision slot — no technology / framework fields. */
export type EngineeringDecision = {
  id: string;
  sessionId: string;
  architect: ArchitectId;
  status: DecisionStatus;
  reason: string;
  sources: DecisionSource[];
  dependencies: string[];
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
  version: number;
};

export type WorkflowTransition = {
  from: DecisionStatus;
  to: DecisionStatus;
};

export type DependencyEdge = {
  id: string;
  fromArchitect: ArchitectId;
  toArchitect: ArchitectId;
};

export type ConflictType =
  | "missing_dependency"
  | "duplicate_decision"
  | "circular_dependency"
  | "review_required"
  | "conflicting_approvals";

export type EngineeringConflict = {
  id: string;
  type: ConflictType;
  severity: "warning" | "error";
  architectIds: ArchitectId[];
  decisionIds: string[];
  summary: string;
};

export type ArbitrationStatus = "open" | "deferred" | "resolved";

/** CTO arbitration record — infrastructure only; no resolution logic yet. */
export type ArbitrationRecord = {
  id: string;
  decisionA: string;
  decisionB: string;
  reason: string;
  status: ArbitrationStatus;
  resolvedAt: string | null;
  createdAt: string;
};

export type CommentThread = {
  id: string;
  targetType: "session" | "decision" | "architect" | "conflict" | "arbitration";
  targetId: string;
  architectId: ArchitectId | null;
  body: string;
  kind: "comment" | "review_note" | "discussion";
  createdAt: string;
};

export type AuditAction =
  | "created"
  | "updated"
  | "reviewed"
  | "approved"
  | "archived"
  | "restored"
  | "superseded"
  | "commented"
  | "transitioned";

export type AuditEntry = {
  id: string;
  action: AuditAction;
  actor: string;
  targetType: string;
  targetId: string;
  note: string;
  createdAt: string;
};

export type HistoryEvent = {
  id: string;
  action: AuditAction | "opened" | "regenerated";
  note: string;
  createdAt: string;
};

export type SessionDiff = {
  fromVersion: number | null;
  toVersion: number;
  summary: string;
  addedDecisionIds: string[];
  removedDecisionIds: string[];
  changedDecisionIds: string[];
  registryChanged: boolean;
};

export type ValidationIssue = {
  id: string;
  type:
    | "orphan_session"
    | "orphan_decision"
    | "circular_dependency"
    | "invalid_workflow_transition"
    | "duplicate_architect"
    | "missing_domain_model";
  severity: "warning" | "error";
  summary: string;
  refs: string[];
};

export type EngineeringSessionPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: PackageStatus;
  domainModelPackageId: string;
  domainModelVersion: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  registry: ArchitectDefinition[];
  registryVersion: number;
  decisions: EngineeringDecision[];
  dependencyGraph: DependencyEdge[];
  workflow: {
    allowedTransitions: WorkflowTransition[];
  };
  conflicts: EngineeringConflict[];
  arbitrations: ArbitrationRecord[];
  comments: CommentThread[];
  audit: AuditEntry[];
  history: HistoryEvent[];
  diff: SessionDiff;
  validation: ValidationIssue[];
  /** Software Architect Engine output — null until generated. */
  softwareArchitecture: SoftwareArchitectureDecision | null;
  /** Backend Architect Engine output — null until generated. */
  backendArchitecture: BackendArchitectureDecision | null;
  /** Database Architect Engine output — null until generated. */
  databaseArchitecture: DatabaseArchitectureDecision | null;
  /** API Architect Engine output — null until generated. */
  apiArchitecture: ApiArchitectureDecision | null;
  /** Security Architect Engine output — null until generated. */
  securityArchitecture: SecurityArchitectureDecision | null;
  /** Performance Architect Engine output — null until generated. */
  performanceArchitecture: PerformanceArchitectureDecision | null;
  /** Scalability Architect Engine output — null until generated. */
  scalabilityArchitecture: ScalabilityArchitectureDecision | null;
  /** CTO Engineering Review Board output — null until generated. */
  ctoReview: CtoReviewDecision | null;
};

export type EngineeringOverview = {
  projectId: string;
  startupName: string;
  domainModelPackageId: string | null;
  domainModelVersion: number | null;
  domainModelStatus: "draft" | "approved" | "archived" | null;
  current: EngineeringSessionPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: PackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
