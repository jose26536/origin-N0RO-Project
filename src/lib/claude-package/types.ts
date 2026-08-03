import type {
  ProjectAssemblyPayload,
  ProjectSpecification,
} from "@/lib/project-assembly";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ClaudePackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ClaudeReviewSection = {
  id: string;
  title: string;
  findings: string[];
  risks: string[];
  recommendations: string[];
  score: number;
};

export type ClaudePackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ClaudePackageStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  reviews: ClaudeReviewSection[];
  sprintCritiques: Array<{
    id: string;
    phaseName: string;
    critique: string[];
  }>;
  productionReadiness: {
    score: number;
    blockers: string[];
    notes: string[];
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

export type ClaudePackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: ClaudePackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ClaudePackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ClaudePackageInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  uagSessionId: string;
  uagSessionVersion: number;
};

export type SpecOnly = {
  specification: ProjectSpecification;
  startupName: string;
};
