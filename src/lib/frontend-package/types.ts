import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type {
  ExportPackage,
  UniversalArtifact,
} from "@/lib/universal-artifact-generator";

export type FrontendPackageStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ScreenKind =
  | "auth"
  | "dashboard"
  | "list"
  | "detail"
  | "form"
  | "settings"
  | "admin"
  | "analytics"
  | "notifications"
  | "wizard";

export type LayoutKind =
  | "public"
  | "authenticated"
  | "admin"
  | "workspace"
  | "modal"
  | "wizard";

export type ComponentKind =
  | "table"
  | "card"
  | "form"
  | "chart"
  | "dialog"
  | "list"
  | "navigation"
  | "search"
  | "filter"
  | "widget"
  | "timeline";

export type FrontendScreenSpec = {
  id: string;
  name: string;
  kind: ScreenKind;
  layout: LayoutKind;
  sourceUseCaseIds: string[];
  sourceResourceIds: string[];
  sourceCommandIds: string[];
  sourceQueryIds: string[];
  purpose: string;
  requiresAuth: boolean;
  permissions: string[];
};

export type FrontendLayoutSpec = {
  id: string;
  kind: LayoutKind;
  name: string;
  screenIds: string[];
  purpose: string;
};

export type FrontendComponentSpec = {
  id: string;
  kind: ComponentKind;
  name: string;
  screenIds: string[];
  purpose: string;
};

export type NavigationNode = {
  id: string;
  label: string;
  screenId: string | null;
  children: string[];
  protected: boolean;
};

export type NavigationSpec = {
  tree: NavigationNode[];
  sidebar: string[];
  topNavigation: string[];
  breadcrumbs: Array<{ screenId: string; trail: string[] }>;
  deepLinks: Array<{ screenId: string; pathHint: string }>;
  protectedRoutes: string[];
};

export type StateManagementSpec = {
  globalState: string[];
  sessionState: string[];
  localState: string[];
  cache: string[];
  optimisticUpdates: string[];
  offlineStrategy: string;
};

export type FormsSpec = {
  validationStrategy: string;
  wizardStrategy: string;
  errorStrategy: string;
  submissionFlow: string;
  draftSaving: string;
  formScreenIds: string[];
};

export type PermissionsSpec = {
  roleVisibility: string[];
  routeGuards: string[];
  featureAccess: string[];
  uiPermissions: string[];
};

export type UserFlowSpec = {
  id: string;
  name: string;
  mermaid: string;
  screenIds: string[];
};

export type FrontendValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "unused_screen"
    | "broken_navigation"
    | "missing_component"
    | "duplicate_view"
    | "missing_permission"
    | "missing_form"
    | "missing_user_flow"
    | "missing_prerequisite";
  message: string;
  screenId: string | null;
};

export type ReadinessDimension = {
  id: string;
  label: string;
  score: number;
  explanation: string;
};

export type FrontendRoadmapItem = {
  order: number;
  title: string;
  phaseId: string | null;
  phaseName: string | null;
  focus: string;
};

export type FrontendArchitecturePackage = {
  overview: string;
  navigationGraphMermaid: string;
  stateManagement: StateManagementSpec;
  forms: FormsSpec;
  permissions: PermissionsSpec;
};

export type FrontendPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: FrontendPackageStatus;
  uagSessionId: string | null;
  uagSessionVersion: number | null;
  backendPackageId: string | null;
  backendPackageVersion: number | null;
  databasePackageId: string | null;
  databasePackageVersion: number | null;
  apiPackageId: string | null;
  apiPackageVersion: number | null;
  domainModelId: string;
  domainModelVersion: number;
  buildPlanId: string | null;
  buildPlanVersion: number | null;
  screens: FrontendScreenSpec[];
  layouts: FrontendLayoutSpec[];
  components: FrontendComponentSpec[];
  navigation: NavigationSpec;
  flows: UserFlowSpec[];
  architecture: FrontendArchitecturePackage;
  readiness: { overall: number; dimensions: ReadinessDimension[] };
  roadmap: FrontendRoadmapItem[];
  validation: FrontendValidationIssue[];
  artifacts: UniversalArtifact[];
  exports: ExportPackage[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type FrontendPackageOverview = {
  projectId: string;
  startupName: string;
  prerequisites: {
    requirements: boolean;
    useCases: boolean;
    domainModel: boolean;
    engineering: boolean;
    ctoReview: boolean;
    buildPlan: boolean;
    backendPackage: boolean;
    databasePackage: boolean;
    apiPackage: boolean;
    uag: boolean;
  };
  blockingIssues: string[];
  current: FrontendPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: FrontendPackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export type FrontendPackageInputs = {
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
  uagSessionId: string;
  uagSessionVersion: number;
};
