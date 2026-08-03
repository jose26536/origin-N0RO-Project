export type Severity = "critical" | "high" | "medium" | "low";
export type Priority =
  | "critical"
  | "high"
  | "medium"
  | "low"
  | "future"
  | "debt"
  | "security"
  | "performance"
  | "scalability"
  | "maintainability"
  | "deployment"
  | "infrastructure";

export type Difficulty = "trivial" | "easy" | "moderate" | "hard" | "epic";

export type ValidationIssue = {
  id: string;
  code: string;
  title: string;
  description: string;
  severity: Severity;
  sections: string[];
  recommendation: string;
  passed: boolean;
};

export type ValidationReport = {
  passed: number;
  failed: number;
  warnings: number;
  score: number;
  status: "healthy" | "needs_attention" | "critical";
  issues: ValidationIssue[];
};

export type CtoRecommendation = {
  id: string;
  title: string;
  category: Priority;
  reason: string;
  impact: string;
  difficulty: Difficulty;
  priority: Severity;
  estimatedBenefit: string;
};

export type RiskItem = {
  id: string;
  category:
    | "business"
    | "technical"
    | "budget"
    | "timeline"
    | "architecture"
    | "deployment"
    | "security"
    | "infrastructure"
    | "ai_cost"
    | "vendor_lockin";
  title: string;
  severity: Severity;
  probability: "unlikely" | "possible" | "likely" | "almost_certain";
  impact: string;
  mitigation: string;
};

export type ReadinessScores = {
  business: number;
  technology: number;
  ux: number;
  architecture: number;
  database: number;
  security: number;
  infrastructure: number;
  funding: number;
  launch: number;
  marketing: number;
  overall: number;
};

export type MissingFeature = {
  id: string;
  name: string;
  category: string;
  reason: string;
  recommendation: string;
  priority: Severity;
};

export type DependencyNode = {
  id: string;
  label: string;
  layer:
    | "business"
    | "features"
    | "database"
    | "api"
    | "frontend"
    | "infrastructure"
    | "deployment";
  detail?: string;
};

export type DependencyEdge = {
  id: string;
  from: string;
  to: string;
  label?: string;
};

export type DependencyGraph = {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
};

export type CostLine = {
  id: string;
  item: string;
  amount: number;
  currency: string;
  reason: string;
  category: string;
};

export type CostIntelligence = {
  currency: string;
  total: number;
  lines: CostLine[];
  narrative: string;
};

export type ArchitectureDimension = {
  key:
    | "scalability"
    | "maintainability"
    | "performance"
    | "security"
    | "reliability"
    | "availability"
    | "cost";
  score: number;
  finding: string;
  suggestion: string;
};

export type ArchitectureReview = {
  bottlenecks: string[];
  dimensions: ArchitectureDimension[];
  summary: string;
};

export type BlueprintHealth = {
  version: number;
  healthStatus: "excellent" | "good" | "fair" | "poor" | "critical";
  validationStatus: "passed" | "warnings" | "failed";
  approvedSections: string[];
  pendingSections: string[];
  confidenceScore: number;
  lastValidation: string;
};

export type IntelligencePayload = {
  projectId: string;
  startupName: string;
  generatedAt: string;
  validation: ValidationReport;
  recommendations: CtoRecommendation[];
  risks: RiskItem[];
  readiness: ReadinessScores;
  missingFeatures: MissingFeature[];
  dependencies: DependencyGraph;
  cost: CostIntelligence;
  architectureReview: ArchitectureReview;
  health: BlueprintHealth;
};
