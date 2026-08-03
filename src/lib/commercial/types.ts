/** AI Commercial Intelligence — interactive proposal workspace (SPRINT_33). */

export type RiskBand = "low" | "medium" | "high";

export type ScopeItemPriority = "must" | "should" | "could" | "wont";

export type PaymentPlanId =
  | "full"
  | "fifty_fifty"
  | "monthly"
  | "milestone"
  | "subscription"
  | "retainer";

export type CommercialAnalysis = {
  businessComplexity: number;
  featureCount: number;
  moduleCount: number;
  screenCount: number;
  userTypes: string[];
  integrations: string[];
  securityNotes: string[];
  performanceNotes: string[];
  scalabilityNotes: string[];
  infrastructureNotes: string[];
  maintenanceNotes: string[];
  riskBand: RiskBand;
  teamSize: number;
  engineeringWeeks: number;
  qaWeeks: number;
  deploymentWeeks: number;
  confidence: number;
  summary: string;
};

export type CommercialLineItem = {
  id: string;
  label: string;
  category:
    | "module"
    | "engineering"
    | "qa"
    | "infra"
    | "deploy"
    | "support"
    | "risk"
    | "contingency"
    | "margin";
  amount: number;
  hours: number;
  explanation: string;
  included: boolean;
  removable: boolean;
  priority: ScopeItemPriority;
};

export type TimelineWeek = {
  week: number;
  label: string;
  focus: string;
  deliverables: string[];
  dependencies: string[];
  onCriticalPath: boolean;
  risk?: string;
};

export type MilestoneItem = {
  id: string;
  name: string;
  week: number;
  percent: number;
  amount: number;
  deliverables: string[];
  locked: boolean;
};

export type PaymentOption = {
  id: PaymentPlanId;
  label: string;
  description: string;
  schedule: Array<{ label: string; percent: number; amount: number }>;
  recommended: boolean;
  why: string;
};

export type RoiProjection = {
  developmentCost: number;
  estimatedRevenueYear1: number;
  breakEvenMonths: number;
  estimatedRoiPercent: number;
  paybackMonths: number;
  growthPotential: string;
  businessImpact: string[];
};

export type CommercialRisk = {
  id: string;
  band: RiskBand;
  title: string;
  detail: string;
  owner: "noro" | "customer" | "shared";
};

export type NegotiationSuggestion = {
  id: string;
  title: string;
  detail: string;
  impact: string;
  action:
    | "reduce_scope"
    | "split_milestones"
    | "move_features"
    | "monthly_payments"
    | "alt_architecture";
};

export type CommercialWorkspace = {
  version: number;
  generatedAt: string;
  analysis: CommercialAnalysis;
  lineItems: CommercialLineItem[];
  currency: string;
  subtotal: number;
  contingency: number;
  margin: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  depositPercent: number;
  depositAmount: number;
  timeline: TimelineWeek[];
  milestones: MilestoneItem[];
  paymentOptions: PaymentOption[];
  selectedPaymentPlan: PaymentPlanId;
  roi: RoiProjection;
  risks: CommercialRisk[];
  assumptions: string[];
  customerResponsibilities: string[];
  negotiationLog: Array<{
    id: string;
    at: string;
    message: string;
    suggestions: NegotiationSuggestion[];
  }>;
  changeLog: Array<{
    id: string;
    at: string;
    note: string;
    totalBefore: number;
    totalAfter: number;
  }>;
};

export const COMMERCIAL_SECTION_KEY = "commercial_workspace" as const;
