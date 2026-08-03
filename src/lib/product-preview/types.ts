/** Product Preview — interactive sales preview before payment. */

export type ProductPreviewStatus =
  | "draft"
  | "ready"
  | "improving"
  | "approved"
  | "superseded"
  | "archived";

export type PreviewThemeMode = "dark" | "light";

export type PreviewBrand = {
  name: string;
  tagline: string;
  industry: string;
  primary: string;
  accent: string;
  background: string;
  surface: string;
  elevated: string;
  text: string;
  muted: string;
  border: string;
  fontDisplay: string;
  fontBody: string;
  mood: string;
  radius: "sharp" | "soft" | "pill";
};

export type PreviewNavItem = {
  id: string;
  label: string;
  screenId: string;
  icon: "home" | "grid" | "users" | "settings" | "chart" | "shield" | "spark";
};

export type PreviewSectionKind =
  | "hero"
  | "features"
  | "stats"
  | "cta"
  | "table"
  | "chart"
  | "form"
  | "list"
  | "tabs"
  | "empty"
  | "pricing"
  | "settings_group"
  | "dialog_demo";

export type PreviewSection = {
  id: string;
  kind: PreviewSectionKind;
  title: string;
  body?: string;
  items?: Array<{
    id: string;
    label: string;
    detail?: string;
    value?: string;
    tone?: "neutral" | "ok" | "warn" | "bad" | "live";
  }>;
  actions?: Array<{ id: string; label: string; style: "primary" | "ghost" }>;
  fields?: Array<{
    id: string;
    label: string;
    placeholder: string;
    type: "text" | "email" | "select" | "toggle";
    options?: string[];
  }>;
  chart?: Array<{ label: string; value: number }>;
};

export type PreviewScreenKind =
  | "landing"
  | "dashboard"
  | "workspace"
  | "admin"
  | "settings"
  | "auth"
  | "pricing"
  | "mobile";

export type PreviewScreen = {
  id: string;
  slug: string;
  name: string;
  kind: PreviewScreenKind;
  purpose: string;
  primaryActions: string[];
  sections: PreviewSection[];
};

export type DesignScore = {
  ux: number;
  ui: number;
  accessibility: number;
  responsiveness: number;
  performance: number;
  businessFit: number;
  consistency: number;
  /** Phase 04 dimensions */
  visualQuality?: number;
  modernity?: number;
  interaction?: number;
  professionalLevel?: number;
  overall: number;
  threshold: number;
  passes: boolean;
  notes: string[];
};

export type PreviewImprovement = {
  id: string;
  at: string;
  instruction: string;
  summary: string;
};

export type ProductPreviewPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: ProductPreviewStatus;
  theme: PreviewThemeMode;
  brand: PreviewBrand;
  navigation: PreviewNavItem[];
  screens: PreviewScreen[];
  /** Live generated application (Phase 04 Product Synthesis). */
  app: import("@/lib/product-synthesis/types").ProductAppSpec | null;
  designScore: DesignScore;
  customerProblem: string;
  customerAudience: string;
  businessGoals: string[];
  history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  improvements: PreviewImprovement[];
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  immutable?: boolean;
  /** Client collaboration workspace (SPRINT_32). */
  collaboration?: import("./collaboration/types").CollaborationState | null;
};

export type ProductPreviewOverview = {
  projectId: string;
  startupName: string;
  current: ProductPreviewPayload | null;
  approved: boolean;
  paid: boolean;
  canGenerateProposal: boolean;
  canStartExecution: boolean;
  history: Array<{
    id: string;
    version: number;
    status: ProductPreviewStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};

export const DESIGN_SCORE_THRESHOLD = 95;
