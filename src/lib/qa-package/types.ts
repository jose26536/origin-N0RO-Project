import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type QaPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type QaSurfaceKind =
  | "unit"
  | "integration"
  | "contract"
  | "e2e"
  | "accessibility"
  | "security"
  | "performance";

export type QaSurfaceSpec = {
  id: string;
  name: string;
  kind: QaSurfaceKind;
  sourceScreenIds: string[];
  sourceResourceIds: string[];
  sourceModuleIds: string[];
  purpose: string;
};

export type QaPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: QaPackageStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  frontendPackageId: string | null;
  frontendPackageVersion: number | null;
  apiPackageId: string | null;
  apiPackageVersion: number | null;
  backendPackageId: string | null;
  backendPackageVersion: number | null;
  domainModelId: string;
  domainModelVersion: number;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  surfaces: QaSurfaceSpec[];
  coverageNotes: string[];
  readiness: { overall: number; explanation: string };
  validation: Array<{
    id: string;
    severity: "error" | "warning";
    type: string;
    message: string;
  }>;
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type QaPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: Record<string, boolean>;
  blockingIssues: string[];
  current: QaPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: QaPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type QaPackageInputs = {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  buildPlan: BuildPlanPayload;
  backendPackage: BackendPackagePayload;
  databasePackage: DatabasePackagePayload;
  apiPackage: ApiPackagePayload;
  frontendPackage: FrontendPackagePayload;
  uagSessionId: string;
  uagSessionVersion: number;
};
