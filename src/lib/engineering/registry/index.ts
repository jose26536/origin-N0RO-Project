import type { ArchitectDefinition, ArchitectId } from "../types";

/**
 * Default council registry — roles only, zero technology choices.
 * Order encodes the default dependency cascade (software → … → cto).
 */
const DEFAULT_ORDER: Array<{
  id: ArchitectId;
  label: string;
  role: string;
  dependencies: ArchitectId[];
}> = [
  {
    id: "software",
    label: "Software Architect",
    role: "Owns overall system shape and modular boundaries from the domain model",
    dependencies: [],
  },
  {
    id: "backend",
    label: "Backend Architect",
    role: "Owns server-side domain behavior and application services",
    dependencies: ["software"],
  },
  {
    id: "frontend",
    label: "Frontend Architect",
    role: "Owns interactive surfaces and user-facing flows from use cases",
    dependencies: ["software"],
  },
  {
    id: "database",
    label: "Database Architect",
    role: "Owns persistence boundaries implied by entities and aggregates",
    dependencies: ["backend"],
  },
  {
    id: "api",
    label: "API Architect",
    role: "Owns external and internal contract surfaces between contexts",
    dependencies: ["backend", "frontend"],
  },
  {
    id: "security",
    label: "Security Architect",
    role: "Owns trust boundaries, access, and threat constraints",
    dependencies: ["api", "database"],
  },
  {
    id: "performance",
    label: "Performance Architect",
    role: "Owns latency, throughput, and efficiency constraints",
    dependencies: ["backend", "frontend", "database"],
  },
  {
    id: "scalability",
    label: "Scalability Architect",
    role: "Owns growth, capacity, and distribution strategy",
    dependencies: ["performance", "database"],
  },
  {
    id: "devops",
    label: "DevOps Architect",
    role: "Owns delivery, environments, and operational readiness",
    dependencies: ["scalability", "security"],
  },
  {
    id: "qa",
    label: "QA Architect",
    role: "Owns verification strategy grounded in acceptance and domain rules",
    dependencies: ["api", "frontend", "backend"],
  },
  {
    id: "cost",
    label: "Cost Architect",
    role: "Owns cost tradeoffs across delivery and operations",
    dependencies: ["devops", "scalability"],
  },
  {
    id: "cto",
    label: "CTO",
    role: "Owns cross-cutting arbitration and final engineering coherence",
    dependencies: [
      "software",
      "backend",
      "frontend",
      "database",
      "api",
      "security",
      "performance",
      "scalability",
      "devops",
      "qa",
      "cost",
    ],
  },
];

export function buildDefaultRegistry(): ArchitectDefinition[] {
  return DEFAULT_ORDER.map((row, index) => ({
    id: row.id,
    label: row.label,
    role: row.role,
    enabled: true,
    order: index + 1,
    dependencies: [...row.dependencies],
    status: "enabled" as const,
  }));
}

export function enabledArchitects(
  registry: ArchitectDefinition[],
): ArchitectDefinition[] {
  return registry
    .filter((a) => a.enabled && a.status === "enabled")
    .slice()
    .sort((a, b) => a.order - b.order);
}

export function findDuplicateArchitectIds(
  registry: ArchitectDefinition[],
): ArchitectId[] {
  const seen = new Set<ArchitectId>();
  const dups = new Set<ArchitectId>();
  for (const a of registry) {
    if (seen.has(a.id)) dups.add(a.id);
    seen.add(a.id);
  }
  return [...dups];
}
