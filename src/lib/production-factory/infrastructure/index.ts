import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { ProductionArtifact } from "../types";
import { art } from "../util";

/** Infrastructure definitions only — no live deployment. */
export function generateInfrastructureArtifacts(input: {
  engineering: EngineeringSessionPayload;
}): {
  artifacts: ProductionArtifact[];
  components: Array<{ id: string; name: string; purpose: string }>;
} {
  const cache =
    (input.engineering.databaseArchitecture as { cache?: { choice?: string } } | null)
      ?.cache?.choice ?? "Redis";
  const db =
    (input.engineering.databaseArchitecture as { database?: { choice?: string } } | null)
      ?.database?.choice ?? "PostgreSQL";

  const components = [
    {
      id: "infra-postgres",
      name: db,
      purpose: "Primary relational datastore (Engineering Brain)",
    },
    {
      id: "infra-redis",
      name: cache,
      purpose: "Cache / session / rate-limit backing store",
    },
    {
      id: "infra-object-storage",
      name: "Object Storage",
      purpose: "Binary assets and backups",
    },
    {
      id: "infra-queue",
      name: "Queue",
      purpose: "Async jobs and background work",
    },
    {
      id: "infra-cdn",
      name: "CDN",
      purpose: "Edge delivery for static assets",
    },
    {
      id: "infra-monitoring",
      name: "Monitoring",
      purpose: "Metrics, traces, uptime",
    },
    {
      id: "infra-logging",
      name: "Logging",
      purpose: "Centralized application logs",
    },
  ];

  const artifacts = [
    art(
      "production/infrastructure/INFRASTRUCTURE.md",
      "infra_doc",
      "infrastructure",
      [
        `# Infrastructure Architecture`,
        "",
        "Definition only — no resources are provisioned by this package.",
        "Grounded in Engineering Brain database/cache decisions.",
        "",
        ...components.map((c) => `- **${c.name}** (${c.id}): ${c.purpose}`),
        "",
      ].join("\n"),
      ["engineering"],
    ),
    art(
      "production/infrastructure/architecture.json",
      "infra_json",
      "infrastructure",
      JSON.stringify({ kind: "n0ro.infrastructure_definition", components }, null, 2) +
        "\n",
      ["engineering"],
    ),
  ];

  return { artifacts, components };
}
