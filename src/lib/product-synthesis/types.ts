/** Product Synthesis — generated live application contract (pre-payment). */

export type NavLayout = "sidebar" | "top";

export type DesignSystemSpec = {
  typography: {
    display: string;
    body: string;
    mono: string;
    scale: { xs: number; sm: number; md: number; lg: number; xl: number; hero: number };
  };
  spacing: { unit: number; density: "compact" | "comfortable" | "airy" };
  radius: "sharp" | "soft" | "pill";
  elevation: "flat" | "soft" | "glass";
  motion: { durationMs: number; easing: string };
  colors: {
    primary: string;
    accent: string;
    background: string;
    surface: string;
    elevated: string;
    text: string;
    muted: string;
    border: string;
    success: string;
    warning: string;
    danger: string;
  };
  gradients: string[];
};

export type EntityField = {
  id: string;
  label: string;
  type: "text" | "email" | "number" | "select" | "date" | "textarea" | "status";
  required?: boolean;
  options?: string[];
  searchable?: boolean;
  filterable?: boolean;
};

export type EntitySpec = {
  id: string;
  name: string;
  plural: string;
  icon: string;
  fields: EntityField[];
  seedRows: Array<Record<string, string>>;
};

export type RouteSpec = {
  id: string;
  path: string;
  label: string;
  icon: string;
  page: PageKind;
  entityId?: string;
  inNav: boolean;
  mobile: boolean;
};

export type PageKind =
  | "landing"
  | "dashboard"
  | "entity_list"
  | "settings"
  | "billing"
  | "admin"
  | "profile"
  | "notifications"
  | "analytics"
  | "onboarding";

export type ComponentFile = {
  path: string;
  language: "tsx";
  description: string;
  source: string;
};

export type ProductScore = {
  visualQuality: number;
  ux: number;
  accessibility: number;
  performance: number;
  consistency: number;
  businessFit: number;
  modernity: number;
  interaction: number;
  responsiveness: number;
  professionalLevel: number;
  overall: number;
  threshold: number;
  passes: boolean;
  notes: string[];
};

export type ProductAppSpec = {
  version: number;
  frozen: boolean;
  layout: NavLayout;
  themeDefault: "dark" | "light";
  designSystem: DesignSystemSpec;
  entities: EntitySpec[];
  routes: RouteSpec[];
  features: {
    search: boolean;
    notifications: boolean;
    darkModeToggle: boolean;
    pagination: boolean;
    filters: boolean;
    createEditDelete: boolean;
    charts: boolean;
    onboarding: boolean;
  };
  /** Generated React sources — implementation contract for workers. */
  files: ComponentFile[];
  score: ProductScore;
  affectedComponentIds: string[];
};

export const PRODUCT_SCORE_THRESHOLD = 95;
