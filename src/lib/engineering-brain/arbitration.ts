import { ARCHITECTS, type ArchitectId } from "./types";
import type {
  ArbitrationConflict,
  CtoArbitrationRecord,
  EngineeringDecisionRecord,
} from "./types";

/**
 * Deterministic CTO arbitration over existing architect decisions.
 * Does not invent technologies — only detects conflicts and gaps.
 */
export function runCtoArbitration(
  decisions: EngineeringDecisionRecord[],
): CtoArbitrationRecord {
  const byId = new Map(
    decisions.map((d) => [d.architectId as ArchitectId, d]),
  );
  const conflicts: ArbitrationConflict[] = [];
  const gaps: string[] = [];

  for (const architect of ARCHITECTS) {
    if (architect.id === "cto") continue;
    const record = byId.get(architect.id);
    if (!record?.decision) {
      gaps.push(`${architect.label} has not decided yet.`);
    }
  }

  const software = byId.get("software")?.decision?.toLowerCase() ?? null;
  const backend = byId.get("backend")?.decision?.toLowerCase() ?? null;
  const frontend = byId.get("frontend")?.decision?.toLowerCase() ?? null;
  const database = byId.get("database")?.decision?.toLowerCase() ?? null;
  const devops = byId.get("devops")?.decision?.toLowerCase() ?? null;
  const api = byId.get("api")?.decision?.toLowerCase() ?? null;
  const security = byId.get("security")?.decision?.toLowerCase() ?? null;
  const scalability = byId.get("scalability")?.decision?.toLowerCase() ?? null;
  const performance = byId.get("performance")?.decision?.toLowerCase() ?? null;

  if (software?.includes("microservice") && backend?.includes("express")) {
    conflicts.push({
      id: "soft-backend-express-micro",
      severity: "high",
      architects: ["Software Architect", "Backend Architect"],
      summary:
        "Microservices topology with Express often lacks the structure Nest/FastAPI provide for service boundaries.",
      resolution:
        "Prefer NestJS (or FastAPI) for a microservices topology, or keep Express only under a Modular Monolith.",
      resolved: false,
    });
  }

  if (software?.includes("monolith") && scalability?.includes("shard")) {
    conflicts.push({
      id: "soft-scale-shard",
      severity: "medium",
      architects: ["Software Architect", "Scalability Architect"],
      summary:
        "Aggressive sharding is usually premature for a Modular Monolith MVP.",
      resolution:
        "Defer sharding; use vertical scale + read replicas until service boundaries justify extraction.",
      resolved: false,
    });
  }

  if (frontend?.includes("vue") && devops?.includes("vercel")) {
    conflicts.push({
      id: "fe-devops-vue-vercel",
      severity: "medium",
      architects: ["Frontend Architect", "DevOps Architect"],
      summary:
        "Vercel is optimized for Next.js; Vue deployments may need alternate hosting assumptions.",
      resolution:
        "Pair Vue with Railway/Docker, or switch frontend decision to Next.js for Vercel.",
      resolved: false,
    });
  }

  if (database?.includes("sqlite") && scalability?.includes("horizontal")) {
    conflicts.push({
      id: "db-scale-sqlite",
      severity: "critical",
      architects: ["Database Architect", "Scalability Architect"],
      summary: "SQLite cannot support horizontal write scaling.",
      resolution: "Use PostgreSQL (+ Prisma) when horizontal scale is a goal.",
      resolved: false,
    });
  }

  if (
    api?.includes("graphql") &&
    performance?.includes("cdn") &&
    !performance?.includes("cache")
  ) {
    conflicts.push({
      id: "api-perf-graphql-cdn",
      severity: "low",
      architects: ["API Architect", "Performance Architect"],
      summary:
        "GraphQL over CDN alone is weak without a caching/persisted-query strategy.",
      resolution: "Add persisted queries + edge/server cache policy.",
      resolved: false,
    });
  }

  if (
    security?.includes("magic link") &&
    api?.includes("rate") === false &&
    security &&
    !/rate/.test(security)
  ) {
    conflicts.push({
      id: "sec-api-magic-rate",
      severity: "high",
      architects: ["Security Architect", "API Architect"],
      summary: "Magic-link auth without rate limiting invites email bombing.",
      resolution: "Require rate limiting on auth endpoints in both decisions.",
      resolved: false,
    });
  }

  if (devops?.includes("kubernetes") && software?.includes("monolith")) {
    conflicts.push({
      id: "devops-k8s-monolith",
      severity: "low",
      architects: ["DevOps Architect", "Software Architect"],
      summary:
        "Kubernetes for an early Modular Monolith often adds ops cost without benefit.",
      resolution:
        "Prefer Railway/Docker Compose for MVP; reserve Kubernetes for multi-service scale.",
      resolved: false,
    });
  }

  // Mark soft-resolved when opposing decision is still empty (gap, not conflict)
  const actionable = conflicts.filter((c) =>
    c.architects.every((label) => {
      const arch = ARCHITECTS.find((a) => a.label === label);
      return Boolean(arch && byId.get(arch.id)?.decision);
    }),
  );

  const criticalOpen = actionable.filter(
    (c) => !c.resolved && (c.severity === "critical" || c.severity === "high"),
  );

  const decidedCount = decisions.filter(
    (d) => d.architectId !== "cto" && d.decision,
  ).length;
  const total = ARCHITECTS.length - 1;

  const readyForApproval =
    gaps.length === 0 && criticalOpen.length === 0 && decidedCount === total;

  const summary =
    decidedCount === 0
      ? "No architect decisions yet. Council shell is ready; specialist architects will fill decisions in later sprints."
      : readyForApproval
        ? "All architects decided with no blocking conflicts. Decision set may be approved."
        : `Arbitration complete: ${actionable.length} conflict(s), ${gaps.length} gap(s). ${criticalOpen.length} blocking issue(s) remain.`;

  return {
    id: crypto.randomUUID(),
    status: "complete",
    summary,
    conflicts: actionable,
    gaps,
    readyForApproval,
    createdAt: new Date().toISOString(),
  };
}

export function buildEmptyDecisionSlots(input: {
  blueprintVersion: string;
  intelligenceVersion: string;
  createdAt?: string;
}): Omit<
  EngineeringDecisionRecord,
  "id"
>[] {
  const createdAt = input.createdAt ?? new Date().toISOString();
  return ARCHITECTS.filter((a) => a.id !== "cto").map((architect) => ({
    architect: architect.label,
    architectId: architect.id,
    decision: null,
    optionsConsidered: optionsFor(architect.id),
    rationale:
      "Awaiting specialist architect sprint. Slot reserved in Engineering Brain Core.",
    blueprintVersion: input.blueprintVersion,
    intelligenceVersion: input.intelligenceVersion,
    status: "draft" as const,
    createdAt,
    supersedes: null,
  }));
}

function optionsFor(id: ArchitectId): string[] {
  switch (id) {
    case "software":
      return ["Modular Monolith", "Microservices", "Event-Driven"];
    case "backend":
      return ["NestJS", "FastAPI", "Laravel", "Express"];
    case "frontend":
      return ["Next.js", "React", "Vue"];
    case "database":
      return ["PostgreSQL + Prisma", "PostgreSQL", "MySQL", "SQLite + Prisma"];
    case "api":
      return ["REST", "GraphQL", "REST + OpenAPI"];
    case "devops":
      return ["Docker + Railway", "Vercel", "Kubernetes", "GitHub Actions"];
    case "security":
      return ["JWT + RBAC", "OAuth", "Magic Link", "JWT"];
    case "performance":
      return ["Redis cache", "CDN", "Queue workers", "Lazy loading"];
    case "scalability":
      return ["Vertical first", "Horizontal", "Read replicas", "Sharding"];
    case "cost":
      return ["Hobby tier", "Pro tier", "Reserved capacity"];
    case "qa":
      return ["Unit + E2E", "Contract tests", "Regression suite"];
    case "cto":
      return [];
    default:
      return [];
  }
}
