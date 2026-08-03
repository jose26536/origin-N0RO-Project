/** Client collaboration layer on Product Preview (Figma-like AI feedback). */

export type CollaboratorRole =
  | "owner"
  | "designer"
  | "developer"
  | "client"
  | "stakeholder";

export type CommentKind =
  | "text"
  | "voice"
  | "screenshot"
  | "drawing"
  | "emoji";

export type CommentStatus = "open" | "resolved";

export type ChangeWorkflowStatus =
  | "draft"
  | "pending"
  | "ai_applied"
  | "customer_review"
  | "approved"
  | "frozen"
  | "rejected";

export type PresenceActivity =
  | "viewing"
  | "typing"
  | "commenting"
  | "reviewing"
  | "ai_working"
  | "locked";

export type SelectableComponentKind =
  | "button"
  | "card"
  | "chart"
  | "sidebar"
  | "navbar"
  | "form"
  | "table"
  | "dialog"
  | "hero"
  | "pricing"
  | "footer"
  | "widget"
  | "section"
  | "input"
  | "nav_item";

export type ComponentRegistryItem = {
  id: string;
  name: string;
  kind: SelectableComponentKind;
  purpose: string;
  routePath: string;
  ownerModule: string;
  dependencies: string[];
  filePath: string | null;
  locked: boolean;
  version: number;
  workflow: ChangeWorkflowStatus;
};

export type ComponentComment = {
  id: string;
  componentId: string;
  kind: CommentKind;
  body: string;
  /** Data URL for screenshot / drawing strokes JSON */
  attachment?: string | null;
  emoji?: string | null;
  priority: "low" | "medium" | "high";
  status: CommentStatus;
  authorId: string;
  authorName: string;
  authorRole: CollaboratorRole;
  createdAt: string;
  resolvedAt?: string | null;
};

export type ComponentVersion = {
  id: string;
  componentId: string;
  version: number;
  label: string;
  summary: string;
  snapshot: {
    brandPatch?: Record<string, string>;
    layoutHint?: string;
    styleHints: string[];
    instruction: string;
  };
  createdAt: string;
  authorName: string;
};

export type ComponentChange = {
  id: string;
  componentId: string;
  instruction: string;
  status: ChangeWorkflowStatus;
  aiSummary: string;
  affectedIds: string[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string | null;
};

export type AiSuggestion = {
  id: string;
  componentId: string | null;
  title: string;
  detail: string;
  severity: "info" | "warn" | "critical";
  status: "open" | "accepted" | "rejected" | "asked";
  createdAt: string;
};

export type PresenceUser = {
  id: string;
  name: string;
  role: CollaboratorRole;
  activity: PresenceActivity;
  componentId: string | null;
  color: string;
  updatedAt: string;
};

export type LearnedPreference = {
  id: string;
  kind: "style" | "color" | "typography" | "layout" | "interaction" | "brand";
  value: string;
  source: "accepted" | "rejected" | "comment";
  at: string;
};

export type VisualDiffEntry = {
  id: string;
  componentId: string;
  beforeLabel: string;
  afterLabel: string;
  added: string[];
  removed: string[];
  modified: string[];
  at: string;
};

export type CollaborationReport = {
  generatedAt: string;
  accepted: number;
  rejected: number;
  pending: number;
  openComments: number;
  resolvedComments: number;
  suggestionsOpen: number;
  timeline: Array<{ at: string; label: string }>;
};

export type CollaborationState = {
  mode: "browse" | "comment" | "annotate";
  selectedComponentId: string | null;
  registry: ComponentRegistryItem[];
  comments: ComponentComment[];
  versions: ComponentVersion[];
  changes: ComponentChange[];
  suggestions: AiSuggestion[];
  presence: PresenceUser[];
  preferences: LearnedPreference[];
  diffs: VisualDiffEntry[];
  reviewers: Array<{ id: string; name: string; role: CollaboratorRole }>;
  activeReviewerId: string;
};

export function emptyCollaboration(
  reviewers?: CollaborationState["reviewers"],
): CollaborationState {
  const team = reviewers ?? [
    { id: "u-owner", name: "You", role: "owner" as const },
    { id: "u-design", name: "Alex Design", role: "designer" as const },
    { id: "u-dev", name: "Sam Dev", role: "developer" as const },
    { id: "u-client", name: "Client", role: "client" as const },
  ];
  return {
    mode: "browse",
    selectedComponentId: null,
    registry: [],
    comments: [],
    versions: [],
    changes: [],
    suggestions: [],
    presence: team.map((r, i) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      activity: i === 0 ? "viewing" : "viewing",
      componentId: null,
      color: ["#a855f7", "#6ea8ff", "#34d399", "#fbbf24"][i % 4]!,
      updatedAt: new Date().toISOString(),
    })),
    preferences: [],
    diffs: [],
    reviewers: team,
    activeReviewerId: team[0]!.id,
  };
}
