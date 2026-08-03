import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type GitHubPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type GitHubPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: GitHubPackageStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  branchStrategy: string[];
  commitConvention: string[];
  labels: string[];
  milestones: Array<{ id: string; title: string; description: string }>;
  mergeStrategy: string[];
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

export type GitHubPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: GitHubPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: GitHubPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type GitHubPackageInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
