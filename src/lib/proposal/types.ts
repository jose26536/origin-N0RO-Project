export const PROPOSAL_STATUSES = [
  "draft",
  "internal_review",
  "approved",
  "sent",
  "accepted",
  "rejected",
  "expired",
] as const;

export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const PROPOSAL_SECTION_KEYS = [
  "executive_summary",
  "scope",
  "deliverables",
  "milestones",
  "technical_stack",
  "timeline",
  "team",
  "fixed_price",
  "risks",
  "warranty",
  "support",
  "acceptance_criteria",
  "commercial_workspace",
] as const;

export type ProposalSectionKey = (typeof PROPOSAL_SECTION_KEYS)[number];

export const CUSTOMER_VISIBLE_SECTIONS: ProposalSectionKey[] = [
  "executive_summary",
  "scope",
  "deliverables",
  "timeline",
  "fixed_price",
  "warranty",
  "support",
];

export type PricingLineItem = {
  key: string;
  label: string;
  amount: number;
};

export type PricingEngineInput = {
  featureCount: number;
  complexityScore: number;
  integrationCount: number;
  aiModuleCount: number;
  platformCount: number;
  timelineFactor: number;
  riskLevel: "low" | "medium" | "high";
};

export type PricingEngineResult = {
  currency: string;
  featureCount: number;
  complexityScore: number;
  integrationCount: number;
  aiModuleCount: number;
  platformCount: number;
  timelineFactor: number;
  riskLevel: "low" | "medium" | "high";
  breakdown: PricingLineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  depositPercent: number;
  depositAmount: number;
  remainingBalance: number;
  total: number;
};

export type ProposalSectionContent = {
  headline?: string;
  paragraphs?: string[];
  bullets?: string[];
  groups?: Array<{
    title: string;
    items: string[];
  }>;
  table?: Array<{
    label: string;
    value: string;
  }>;
  metrics?: Array<{
    label: string;
    value: string;
  }>;
};

export type ProposalSectionData = {
  key: ProposalSectionKey;
  title: string;
  sortOrder: number;
  content: ProposalSectionContent;
};

export type ProposalSnapshot = {
  id: string;
  projectId: string;
  publicToken: string;
  status: ProposalStatus;
  title: string;
  customerEmail: string | null;
  currentVersion: number;
  startupName: string;
  sentAt: string | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  expiresAt: string | null;
  versionId: string;
  sections: ProposalSectionData[];
  pricing: PricingEngineResult;
  invoice?: {
    id: string;
    amount: number;
    currency: string;
    status: string;
    readyForCheckout: boolean;
  } | null;
};

export type ProposalListItem = {
  id: string;
  projectId: string;
  title: string;
  status: ProposalStatus;
  currentVersion: number;
  startupName: string;
  customerEmail: string | null;
  total: number | null;
  currency: string | null;
  updatedAt: string;
  publicToken: string;
};

export const STATUS_TRANSITIONS: Record<ProposalStatus, ProposalStatus[]> = {
  draft: ["internal_review", "rejected"],
  internal_review: ["approved", "rejected", "draft"],
  approved: ["sent", "internal_review", "rejected"],
  sent: ["accepted", "rejected", "expired", "internal_review"],
  accepted: [],
  rejected: ["internal_review"],
  expired: ["internal_review"],
};
