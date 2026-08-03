import { z } from "zod";

export const ANALYSIS_STAGES = [
  {
    id: "business",
    label: "Business Analysis",
    description: "Market, model, and opportunity",
  },
  {
    id: "technical",
    label: "Technical Analysis",
    description: "Complexity, features, and roles",
  },
  {
    id: "product",
    label: "Product Planning",
    description: "Pages, journeys, and UX",
  },
  {
    id: "architecture",
    label: "Architecture Design",
    description: "Stack, auth, and infrastructure",
  },
  {
    id: "database",
    label: "Database Design",
    description: "Schema and relationships",
  },
  {
    id: "api",
    label: "API Design",
    description: "Endpoints and contracts",
  },
  {
    id: "roadmap",
    label: "Development Roadmap",
    description: "Phases, team, and timeline",
  },
  {
    id: "pricing",
    label: "Fixed Price Estimation",
    description: "Investment and assumptions",
  },
] as const;

export type AnalysisStageId = (typeof ANALYSIS_STAGES)[number]["id"];

export type InterviewContext = {
  startupName: string;
  ideaDescription: string;
  customers: string;
  problem: string;
  platform: string;
  needsAuth: boolean;
  payments: string[];
  needsAdmin: boolean;
  needsFileUpload: boolean;
  aiFeatures: string[];
  integrations: string[];
  launchDate: string;
  budget: number | null;
};

export const businessAnalysisSchema = z.object({
  businessSummary: z.string(),
  problem: z.string(),
  solution: z.string(),
  targetCustomers: z.array(z.string()),
  marketOpportunity: z.string(),
  businessModel: z.string(),
  risks: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export const technicalAnalysisSchema = z.object({
  recommendedFeatures: z.array(
    z.object({
      name: z.string(),
      priority: z.enum(["P0", "P1", "P2"]),
      description: z.string(),
    }),
  ),
  userRoles: z.array(
    z.object({
      role: z.string(),
      permissions: z.array(z.string()),
    }),
  ),
  platformStrategy: z.string(),
  complexityAssessment: z.string(),
  integrationNeeds: z.array(z.string()),
});

export const productPlanningSchema = z.object({
  applicationPages: z.array(
    z.object({
      name: z.string(),
      purpose: z.string(),
      primaryActions: z.array(z.string()),
    }),
  ),
  navigationStructure: z.array(
    z.object({
      label: z.string(),
      children: z.array(z.string()).optional(),
    }),
  ),
  uxRecommendations: z.array(z.string()),
});

export const architectureSchema = z.object({
  technicalStack: z.array(z.string()),
  frontendStack: z.array(z.string()),
  backendStack: z.array(z.string()),
  authentication: z.string(),
  payments: z.string(),
  storage: z.string(),
  notifications: z.string(),
  folderStructure: z.array(z.string()),
});

export const databaseDesignSchema = z.object({
  tables: z.array(
    z.object({
      name: z.string(),
      purpose: z.string(),
      columns: z.array(
        z.object({
          name: z.string(),
          type: z.string(),
          notes: z.string().optional(),
        }),
      ),
    }),
  ),
  relationships: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      type: z.string(),
      description: z.string(),
    }),
  ),
  indexingNotes: z.array(z.string()),
  dataRules: z.array(z.string()),
});

export const apiDesignSchema = z.object({
  endpoints: z.array(
    z.object({
      method: z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]),
      path: z.string(),
      description: z.string(),
      auth: z.boolean(),
    }),
  ),
  authModel: z.string(),
  versioning: z.string(),
  errorStrategy: z.string(),
});

export const roadmapSchema = z.object({
  phases: z.array(
    z.object({
      name: z.string(),
      durationWeeks: z.number(),
      deliverables: z.array(z.string()),
    }),
  ),
  estimatedTimeline: z.string(),
  recommendedTeam: z.array(
    z.object({
      role: z.string(),
      count: z.number(),
      focus: z.string(),
    }),
  ),
  milestones: z.array(z.string()),
});

export const pricingSchema = z.object({
  estimatedFixedPrice: z.number(),
  currency: z.literal("USD"),
  priceBreakdown: z.array(
    z.object({
      item: z.string(),
      amount: z.number(),
    }),
  ),
  assumptions: z.array(z.string()),
  exclusions: z.array(z.string()),
});

export type BusinessAnalysisOutput = z.infer<typeof businessAnalysisSchema>;
export type TechnicalAnalysisOutput = z.infer<typeof technicalAnalysisSchema>;
export type ProductPlanningOutput = z.infer<typeof productPlanningSchema>;
export type ArchitectureOutput = z.infer<typeof architectureSchema>;
export type DatabaseDesignOutput = z.infer<typeof databaseDesignSchema>;
export type ApiDesignOutput = z.infer<typeof apiDesignSchema>;
export type RoadmapOutput = z.infer<typeof roadmapSchema>;
export type PricingOutput = z.infer<typeof pricingSchema>;

export type BlueprintPayload = {
  projectId: string;
  startupName: string;
  status: string;
  business: BusinessAnalysisOutput | null;
  technical: TechnicalAnalysisOutput | null;
  product: ProductPlanningOutput | null;
  architecture: ArchitectureOutput | null;
  database: DatabaseDesignOutput | null;
  api: ApiDesignOutput | null;
  roadmap: RoadmapOutput | null;
  pricing: PricingOutput | null;
};

export type AnalysisStatus = {
  projectId: string;
  status: string;
  stage: AnalysisStageId | "complete" | null;
  stageIndex: number;
  totalStages: number;
  ready: boolean;
  error?: string;
};
