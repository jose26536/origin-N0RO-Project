import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";

export type KnowledgeGraphStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type KnowledgeNodeKind =
  | "project"
  | "module"
  | "architecture_decision"
  | "bug"
  | "qa_rejection"
  | "success"
  | "claude_review"
  | "cursor_mistake"
  | "github_issue"
  | "dependency"
  | "pattern"
  | "reusable_block"
  | "sprint";

export type KnowledgeEdgeKind =
  | "depends_on"
  | "implements"
  | "reviewed_by"
  | "failed_with"
  | "succeeded_with"
  | "reuses"
  | "similar_to"
  | "belongs_to"
  | "blocks"
  | "produces";

export type KnowledgeNode = {
  id: string;
  kind: KnowledgeNodeKind;
  label: string;
  projectId: string | null;
  projectName: string | null;
  refs: string[];
  tags: string[];
  successScore: number | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeEdge = {
  id: string;
  kind: KnowledgeEdgeKind;
  from: string;
  to: string;
  weight: number;
  projectId: string | null;
  note: string;
  createdAt: string;
};

export type DetectedPattern = {
  id: string;
  name: string;
  category: string;
  occurrences: number;
  projectIds: string[];
  successRate: number;
  constituents: string[];
  recommendation: string;
};

export type DuplicateCandidate = {
  id: string;
  moduleLabel: string;
  currentProjectId: string;
  matchProjectId: string;
  matchProjectName: string;
  similarity: number;
  matchNodeId: string;
  suggestion: string;
};

export type ReusableBlock = {
  id: string;
  name: string;
  category:
    | "Authentication"
    | "Payments"
    | "Notifications"
    | "Users"
    | "Dashboard"
    | "Admin"
    | "Billing"
    | "Search"
    | "AI"
    | "Storage"
    | "Other";
  projectIds: string[];
  moduleIds: string[];
  usageCount: number;
  successRate: number;
  summary: string;
};

export type ArchitectureInsight = {
  id: string;
  pattern: string;
  projectCount: number;
  successRate: number;
  recommendation: string;
};

export type ExperienceHint = {
  id: string;
  sprintContext: string | null;
  pastFailure: string;
  prevention: string;
  sourceProjectId: string | null;
  severity: "high" | "medium" | "low";
};

export type EngineeringGraphNode = {
  id: string;
  label: string;
  layer: string;
};

export type EngineeringGraphEdge = {
  id: string;
  from: string;
  to: string;
  reason: string;
};

export type SearchHit = {
  id: string;
  kind: KnowledgeNodeKind;
  label: string;
  projectName: string | null;
  score: number;
  snippet: string;
};

export type KnowledgeInsight = {
  id: string;
  title: string;
  detail: string;
  kind: "reuse" | "pattern" | "risk" | "learning" | "duplicate";
};

export type GlobalMemoryStore = {
  version: number;
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  updatedAt: string;
};

export type KnowledgeGraphSnapshot = {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  patterns: DetectedPattern[];
  duplicates: DuplicateCandidate[];
  reusableBlocks: ReusableBlock[];
  architectureLibrary: ArchitectureInsight[];
  decisionLibrary: KnowledgeNode[];
  experienceHints: ExperienceHint[];
  engineeringGraph: {
    nodes: EngineeringGraphNode[];
    edges: EngineeringGraphEdge[];
    mermaid: string;
  };
  searchIndex: SearchHit[];
  insights: KnowledgeInsight[];
  stats: {
    nodeCount: number;
    edgeCount: number;
    projectCount: number;
    patternCount: number;
    blockCount: number;
  };
};

export type KnowledgeGraphPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: KnowledgeGraphStatus;
  projectSpecificationId: string | null;
  projectSpecificationVersion: number | null;
  memoryVersion: number;
  snapshot: KnowledgeGraphSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type KnowledgeGraphOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: KnowledgeGraphPayload | null;
  memoryStats: {
    version: number;
    nodeCount: number;
    edgeCount: number;
    projectCount: number;
  };
  history: Array<{
    id: string;
    version: number;
    status: KnowledgeGraphStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type KnowledgeGraphInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload | null;
  engineeringSession: EngineeringSessionPayload | null;
  cursorPackage: CursorPackagePayload | null;
  claudePackage: ClaudePackagePayload | null;
  githubPackage: GitHubPackagePayload | null;
  controlCenter: ControlCenterPayload | null;
  orchestrator: OrchestratorPayload | null;
  globalMemory: GlobalMemoryStore;
  uagSessionId: string;
  uagSessionVersion: number;
  searchQuery?: string;
};
