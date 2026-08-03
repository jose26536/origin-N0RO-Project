export const STUDIO_WORKSPACES = [
  {
    id: "overview",
    label: "Overview",
    description: "Startup readiness across every dimension",
  },
  {
    id: "business",
    label: "Business",
    description: "Market, model, risks, and readiness",
  },
  {
    id: "product",
    label: "Product",
    description: "Features, priorities, and ownership",
  },
  {
    id: "ux",
    label: "UX",
    description: "Application map, journeys, and screens",
  },
  {
    id: "architecture",
    label: "Architecture",
    description: "System topology and infrastructure",
  },
  {
    id: "database",
    label: "Database",
    description: "Schema, relationships, and exports",
  },
  {
    id: "api",
    label: "API",
    description: "Modules, contracts, and auth flow",
  },
  {
    id: "roadmap",
    label: "Roadmap",
    description: "Timeline, milestones, and delivery risk",
  },
  {
    id: "pricing",
    label: "Pricing",
    description: "Cost scenarios and commercial terms",
  },
] as const;

export type StudioWorkspaceId = (typeof STUDIO_WORKSPACES)[number]["id"];

export type WorkspaceStatus = "draft" | "in_review" | "approved";

export type StudioComment = {
  id: string;
  section: StudioWorkspaceId;
  body: string;
  author: string;
  createdAt: string;
};

export type StudioHistoryEvent = {
  id: string;
  section: StudioWorkspaceId;
  action: "approved" | "reopened" | "commented" | "exported" | "regenerated";
  note: string;
  createdAt: string;
};

export type SectionStudioState = {
  status: WorkspaceStatus;
  version: number;
};

export type ProjectStudioState = {
  sections: Record<string, SectionStudioState>;
  comments: StudioComment[];
  history: StudioHistoryEvent[];
};

export type ReadinessScores = {
  business: number;
  technology: number;
  ux: number;
  security: number;
  scalability: number;
  funding: number;
  launch: number;
  overall: number;
};
