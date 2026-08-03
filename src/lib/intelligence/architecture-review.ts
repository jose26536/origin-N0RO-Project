import type { BlueprintPayload } from "@/lib/brain/types";
import type { ArchitectureReview } from "./types";

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function reviewArchitecture(
  blueprint: BlueprintPayload,
): ArchitectureReview {
  const stack = [
    ...(blueprint.architecture?.technicalStack ?? []),
    ...(blueprint.architecture?.frontendStack ?? []),
    ...(blueprint.architecture?.backendStack ?? []),
  ].join(" ");
  const storage = blueprint.architecture?.storage ?? "";
  const auth = blueprint.architecture?.authentication ?? "";
  const endpoints = blueprint.api?.endpoints.length ?? 0;
  const tables = blueprint.database?.tables.length ?? 0;
  const sqlite = /sqlite/i.test(storage);
  const hasCache = /redis|cdn|cache/i.test(stack + storage);
  const hasManagedDb = /postgres|mysql|planetscale|neon|rds/i.test(
    stack + storage,
  );

  const bottlenecks: string[] = [];
  if (sqlite) {
    bottlenecks.push(
      "SQLite as primary store becomes a write/concurrency bottleneck under multi-user load.",
    );
  }
  if (endpoints > 20 && tables < 4) {
    bottlenecks.push(
      "Wide API surface over a thin schema suggests chatty endpoints or missing aggregates.",
    );
  }
  if (!hasCache && endpoints >= 8) {
    bottlenecks.push(
      "No caching layer called out for read-heavy API traffic.",
    );
  }
  if (
    (blueprint.product?.applicationPages.length ?? 0) >= 10 &&
    (blueprint.architecture?.frontendStack.length ?? 0) <= 1
  ) {
    bottlenecks.push(
      "Large UI surface with a minimal frontend stack may slow iteration and code-splitting discipline.",
    );
  }
  if (!auth || /minimal|none/i.test(auth)) {
    bottlenecks.push(
      "Weak authentication becomes a cross-cutting bottleneck for every private feature.",
    );
  }

  const dimensions: ArchitectureReview["dimensions"] = [
    {
      key: "scalability",
      score: clamp(sqlite ? 42 : hasManagedDb ? 78 : 62),
      finding: sqlite
        ? "Current storage choice limits horizontal growth."
        : "Data layer can support early growth with care.",
      suggestion: sqlite
        ? "Migrate to managed Postgres and add connection pooling."
        : "Add read replicas or caching when traffic justifies it.",
    },
    {
      key: "maintainability",
      score: clamp(
        55 +
          Math.min((blueprint.architecture?.folderStructure.length ?? 0) * 4, 20),
      ),
      finding: "Folder structure and stack clarity drive long-term change cost.",
      suggestion: "Keep domain modules isolated; avoid cross-layer shortcuts.",
    },
    {
      key: "performance",
      score: clamp(hasCache ? 76 : endpoints > 12 ? 58 : 68),
      finding: hasCache
        ? "Caching signals are present."
        : "Performance relies mostly on application-level efficiency.",
      suggestion: "Index hot queries and define p95 latency targets for P0 APIs.",
    },
    {
      key: "security",
      score: clamp(
        !auth || /none|minimal/i.test(auth)
          ? 40
          : /oauth|rbac|jwt/i.test(auth)
            ? 80
            : 65,
      ),
      finding: "Auth and authorization depth determine blast radius.",
      suggestion: "Enforce auth on private endpoints and rotate secrets via env.",
    },
    {
      key: "reliability",
      score: clamp(hasManagedDb ? 74 : sqlite ? 48 : 62),
      finding: "Durability and failover posture follow the data layer.",
      suggestion: "Add health checks, retries, and backup restore drills.",
    },
    {
      key: "availability",
      score: clamp(hasManagedDb ? 72 : 55),
      finding: "Single-region / single-node setups are fine for MVP, fragile later.",
      suggestion: "Document RTO/RPO and a basic multi-AZ path for launch+.",
    },
    {
      key: "cost",
      score: clamp(sqlite ? 85 : hasManagedDb ? 62 : 70),
      finding: "Lean infra is cheaper early; under-provisioning is expensive later.",
      suggestion: "Budget managed services before marketing-driven spikes.",
    },
  ];

  return {
    bottlenecks,
    dimensions,
    summary:
      bottlenecks.length === 0
        ? "Architecture is coherent for an MVP with no critical bottlenecks detected."
        : `Detected ${bottlenecks.length} architectural pressure point${bottlenecks.length === 1 ? "" : "s"} that should be addressed before scale.`,
  };
}
