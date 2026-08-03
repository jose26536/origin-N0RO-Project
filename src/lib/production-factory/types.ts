import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ImplementationFactoryPayload } from "@/lib/implementation-factory";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ProductionFactoryStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ProductionArtifact = {
  id: string;
  path: string;
  kind: string;
  category:
    | "docker"
    | "kubernetes"
    | "helm"
    | "platform"
    | "cicd"
    | "env"
    | "infrastructure"
    | "monitoring"
    | "security"
    | "release"
    | "plan"
    | "docs";
  content: string;
  sourceIds: string[];
};

export type ProductionValidation = {
  build: "PASS" | "FAIL" | "SKIP";
  tests: "PASS" | "FAIL" | "SKIP";
  security: "PASS" | "FAIL" | "SKIP";
  coverage: "PASS" | "FAIL" | "SKIP";
  dependencies: "PASS" | "FAIL" | "SKIP";
  secrets: "PASS" | "FAIL" | "SKIP";
  performance: "PASS" | "FAIL" | "SKIP";
  docker: "PASS" | "FAIL" | "SKIP";
  cicd: "PASS" | "FAIL" | "SKIP";
  issues: Array<{ id: string; severity: "error" | "warning"; message: string }>;
};

export type ProductionReadiness = {
  score: number;
  pass: boolean;
  dimensions: Array<{ id: string; label: string; score: number; note: string }>;
  explanation: string;
};

export type ReleasePackage = {
  version: string;
  changelog: string[];
  releaseNotes: string[];
  migrationGuide: string[];
};

export type DeploymentPlan = {
  id: string;
  provider:
    | "railway"
    | "vercel"
    | "aws"
    | "azure"
    | "gcp"
    | "digitalocean"
    | "kubernetes";
  steps: string[];
  configPaths: string[];
};

export type ProductionSnapshot = {
  noBusinessLogicInvented: true;
  respectsEngineeringBrain: true;
  artifacts: ProductionArtifact[];
  infrastructure: Array<{ id: string; name: string; purpose: string }>;
  deploymentTargets: string[];
  cicdProviders: string[];
  monitoring: string[];
  securityControls: string[];
  release: ReleasePackage;
  plans: DeploymentPlan[];
  validation: ProductionValidation;
  readiness: ProductionReadiness;
  gate: { accepted: boolean; reason: string };
  stats: {
    artifactCount: number;
    dockerFiles: number;
    cicdFiles: number;
    monitoringFiles: number;
    planCount: number;
  };
};

export type ProductionFactoryPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ProductionFactoryStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  implementationFactoryId: string | null;
  implementationFactoryVersion: number | null;
  snapshot: ProductionSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ProductionFactoryOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  softWarnings: string[];
  current: ProductionFactoryPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ProductionFactoryStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ProductionFactoryInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  implementationFactory: ImplementationFactoryPayload;
  backendPackage?: BackendPackagePayload | null;
  databasePackage?: DatabasePackagePayload | null;
  apiPackage?: ApiPackagePayload | null;
  frontendPackage?: FrontendPackagePayload | null;
  githubPackage?: GitHubPackagePayload | null;
  previous?: ProductionFactoryPayload | null;
  uagSessionId: string;
  uagSessionVersion: number;
};
