import { z } from "zod";

export const ARCHITECTS = [
  {
    id: "software",
    label: "Software Architect",
    decides: "Modular Monolith / Microservices / Event-Driven",
  },
  {
    id: "cto",
    label: "CTO",
    decides: "Cross-cutting tradeoffs and conflict arbitration",
  },
  {
    id: "backend",
    label: "Backend Architect",
    decides: "NestJS / FastAPI / Laravel / Express",
  },
  {
    id: "frontend",
    label: "Frontend Architect",
    decides: "Next.js / React / Vue",
  },
  {
    id: "database",
    label: "Database Architect",
    decides: "PostgreSQL / Prisma / Redis, indexing, partitions",
  },
  {
    id: "api",
    label: "API Architect",
    decides: "REST/GraphQL, versioning, pagination, rate limiting",
  },
  {
    id: "devops",
    label: "DevOps Architect",
    decides: "Docker / Kubernetes / Railway / Vercel / GitHub Actions",
  },
  {
    id: "security",
    label: "Security Architect",
    decides: "JWT / OAuth / RBAC / Magic Link / Rate Limiting",
  },
  {
    id: "performance",
    label: "Performance Architect",
    decides: "Caching / Queue / CDN / Lazy Loading",
  },
  {
    id: "scalability",
    label: "Scalability Architect",
    decides: "Horizontal vs vertical, sharding, load strategy",
  },
  {
    id: "cost",
    label: "Cost Optimization Architect",
    decides: "Infra cost tradeoffs and plan tiers",
  },
  {
    id: "qa",
    label: "QA Architect",
    decides: "Testing strategy, acceptance criteria, regression",
  },
] as const;

export type ArchitectId = (typeof ARCHITECTS)[number]["id"];

export const DECISION_STATUSES = [
  "draft",
  "reviewed",
  "approved",
  "superseded",
] as const;

export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const decisionSetStatuses = [
  "draft",
  "reviewed",
  "approved",
  "superseded",
] as const;

export type DecisionSetStatus = (typeof decisionSetStatuses)[number];

export const engineeringDecisionSchema = z.object({
  id: z.string(),
  architect: z.string(),
  architectId: z.string(),
  decision: z.string().nullable(),
  optionsConsidered: z.array(z.string()),
  rationale: z.string(),
  blueprintVersion: z.string(),
  intelligenceVersion: z.string(),
  status: z.enum(DECISION_STATUSES),
  createdAt: z.string(),
  supersedes: z.string().nullable(),
});

export type EngineeringDecisionRecord = z.infer<
  typeof engineeringDecisionSchema
>;

export const arbitrationConflictSchema = z.object({
  id: z.string(),
  severity: z.enum(["critical", "high", "medium", "low"]),
  architects: z.array(z.string()),
  summary: z.string(),
  resolution: z.string(),
  resolved: z.boolean(),
});

export type ArbitrationConflict = z.infer<typeof arbitrationConflictSchema>;

export const ctoArbitrationSchema = z.object({
  id: z.string(),
  status: z.enum(["pending", "complete"]),
  summary: z.string(),
  conflicts: z.array(arbitrationConflictSchema),
  gaps: z.array(z.string()),
  readyForApproval: z.boolean(),
  createdAt: z.string(),
});

export type CtoArbitrationRecord = z.infer<typeof ctoArbitrationSchema>;

export type EngineeringDecisionSetPayload = {
  id: string;
  projectId: string;
  version: number;
  status: DecisionSetStatus;
  blueprintVersion: string;
  intelligenceVersion: string;
  decisions: EngineeringDecisionRecord[];
  arbitration: CtoArbitrationRecord | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
};

export type EngineeringBrainOverview = {
  projectId: string;
  startupName: string;
  current: EngineeringDecisionSetPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: DecisionSetStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
  architects: typeof ARCHITECTS;
};
