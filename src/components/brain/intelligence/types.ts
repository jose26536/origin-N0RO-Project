export const INTEL_WORKSPACES = [
  {
    id: "overview",
    label: "Overview",
    description: "Executive snapshot of Blueprint intelligence",
  },
  {
    id: "validation",
    label: "Validation",
    description: "Cross-section consistency checks",
  },
  {
    id: "cto",
    label: "AI CTO",
    description: "Executive recommendations by priority",
  },
  {
    id: "risks",
    label: "Risks",
    description: "Business through infrastructure risk register",
  },
  {
    id: "readiness",
    label: "Readiness",
    description: "Startup readiness scores and gauges",
  },
  {
    id: "dependencies",
    label: "Dependencies",
    description: "Business → deployment dependency graph",
  },
  {
    id: "architecture",
    label: "Architecture Review",
    description: "Bottlenecks and quality dimensions",
  },
  {
    id: "cost",
    label: "Cost Analysis",
    description: "Why pricing was generated",
  },
  {
    id: "health",
    label: "Health",
    description: "Blueprint version, confidence, and status",
  },
] as const;

export type IntelWorkspaceId = (typeof INTEL_WORKSPACES)[number]["id"];

export type WorkspaceStatus = "draft" | "in_review" | "approved";

export type IntelComment = {
  id: string;
  section: IntelWorkspaceId;
  body: string;
  author: string;
  createdAt: string;
};

export type IntelHistoryEvent = {
  id: string;
  section: IntelWorkspaceId;
  action: "approved" | "reopened" | "commented" | "exported" | "regenerated";
  note: string;
  createdAt: string;
};

export type SectionIntelState = {
  status: WorkspaceStatus;
  version: number;
};

export type ProjectIntelState = {
  sections: Record<string, SectionIntelState>;
  comments: IntelComment[];
  history: IntelHistoryEvent[];
};
