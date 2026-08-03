import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { AiFactoryPayload } from "@/lib/ai-factory";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type ImplementationFactoryStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type GeneratedFile = {
  id: string;
  path: string;
  language: "typescript" | "tsx" | "sql" | "prisma" | "yaml" | "markdown" | "json";
  moduleId: string | null;
  layer:
    | "application"
    | "domain"
    | "infrastructure"
    | "presentation"
    | "shared"
    | "api"
    | "database"
    | "frontend"
    | "test"
    | "docs"
    | "root";
  kind: string;
  sourceIds: string[];
  content: string;
  changeToken: string;
};

export type ModuleGeneration = {
  id: string;
  name: string;
  sourceModuleId: string;
  layers: Array<"application" | "domain" | "infrastructure" | "presentation" | "shared">;
  fileIds: string[];
  entityIds: string[];
  changeToken: string;
  regenerated: boolean;
};

export type RegenerationPlan = {
  fullRebuild: boolean;
  regeneratedModuleIds: string[];
  skippedModuleIds: string[];
  reason: string;
};

export type ValidationSuite = {
  lint: "PASS" | "FAIL" | "SKIP";
  build: "PASS" | "FAIL" | "SKIP";
  tests: "PASS" | "FAIL" | "SKIP";
  security: "PASS" | "FAIL" | "SKIP";
  architecture: "PASS" | "FAIL" | "SKIP";
  typescript: "PASS" | "FAIL" | "SKIP";
  issues: Array<{ id: string; severity: "error" | "warning"; message: string }>;
  coveragePercent: number;
};

export type ImplementationSnapshot = {
  realSourceCode: true;
  noInvention: true;
  respectsEngineeringBrain: true;
  respectsBuildPlan: true;
  architecturePreserved: true;
  modules: ModuleGeneration[];
  files: GeneratedFile[];
  regeneration: RegenerationPlan;
  validation: ValidationSuite;
  coverage: {
    statements: number;
    branches: number;
    functions: number;
    lines: number;
    reportPath: string;
  };
  docs: string[];
  stats: {
    moduleCount: number;
    fileCount: number;
    testCount: number;
    entityCount: number;
    apiRouteCount: number;
  };
  gate: {
    accepted: boolean;
    reason: string;
  };
};

export type ImplementationFactoryPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ImplementationFactoryStatus;
  projectSpecificationId: string;
  projectSpecificationVersion: number;
  snapshot: ImplementationSnapshot;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type ImplementationFactoryOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  softWarnings: string[];
  current: ImplementationFactoryPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: ImplementationFactoryStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type ImplementationFactoryInputs = {
  projectId: string;
  startupName: string;
  projectSpecification: ProjectAssemblyPayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload;
  databasePackage: DatabasePackagePayload;
  apiPackage: ApiPackagePayload;
  frontendPackage: FrontendPackagePayload;
  qaPackage?: QaPackagePayload | null;
  cursorPackage?: CursorPackagePayload | null;
  aiFactory?: AiFactoryPayload | null;
  previous?: ImplementationFactoryPayload | null;
  changedModuleIds?: string[];
  uagSessionId: string;
  uagSessionVersion: number;
};
