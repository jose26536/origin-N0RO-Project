import type { EngineeringSessionPayload } from "@/lib/engineering";
import type {
  AggregateSpec,
  DatabaseArchitecturePackage,
  DatabaseEntitySpec,
  DatabaseRelationshipSpec,
  LifecycleSpec,
  StorageLayerSpec,
} from "./types";

export function buildDatabaseArchitecture(input: {
  startupName: string;
  entities: DatabaseEntitySpec[];
  aggregates: AggregateSpec[];
  relationships: DatabaseRelationshipSpec[];
  lifecycles: LifecycleSpec[];
  engineeringSession: EngineeringSessionPayload;
}): DatabaseArchitecturePackage {
  const dbDecision =
    input.engineeringSession.databaseArchitecture?.decision ??
    input.engineeringSession.databaseArchitecture?.database ??
    "Approved database architecture decision";

  const overview = [
    `# Data Architecture — ${input.startupName}`,
    "",
    "This package describes the database architecture blueprint only.",
    "It does not contain SQL, Prisma schemas, migrations, indexes, triggers, or seed data.",
    "",
    `Engineering database decision (architecture only): ${String(dbDecision)}`,
    `Entities: ${input.entities.length}`,
    `Aggregates: ${input.aggregates.length}`,
    `Relationships: ${input.relationships.length}`,
  ].join("\n");

  const entityGraphMermaid = [
    "erDiagram",
    ...input.relationships.map((r) => {
      const from = safe(r.fromEntityId);
      const to = safe(r.toEntityId);
      const card = cardinality(r.type);
      return `  ${from} ${card} ${to} : "${escape(r.label || r.type)}"`;
    }),
    ...input.entities
      .filter((e) => !input.relationships.some((r) => r.fromEntityId === e.id || r.toEntityId === e.id))
      .map((e) => `  ${safe(e.id)} {\n    string name\n  }`),
  ].join("\n");

  const aggregateGraphMermaid = [
    "flowchart TB",
    ...input.aggregates.flatMap((a) => [
      `  ${safe(a.id)}["${escape(a.rootName)} Aggregate"]`,
      ...a.memberEntityIds.map(
        (m) => `  ${safe(a.id)} --> ${safe(m)}`,
      ),
    ]),
  ].join("\n");

  const ownershipGraphMermaid = [
    "flowchart LR",
    ...groupByContext(input.entities).flatMap(([ctx, ents]) => [
      `  subgraph ${safe(ctx)}["${escape(ctx)}"]`,
      ...ents.map((e) => `    ${safe(e.id)}["${escape(e.name)}"]`),
      "  end",
    ]),
  ].join("\n");

  const sample = input.lifecycles[0];
  const lifecycleDiagramMermaid = sample
    ? [
        "stateDiagram-v2",
        `  [*] --> ${safeStage(sample.stages[0] ?? "created")}`,
        ...sample.stages.slice(0, -1).map((s, i) => {
          const next = sample.stages[i + 1] ?? "deleted";
          return `  ${safeStage(s)} --> ${safeStage(next)}`;
        }),
        `  ${safeStage(sample.stages[sample.stages.length - 1] ?? "deleted")} --> [*]`,
      ].join("\n")
    : "stateDiagram-v2\n  [*] --> created\n  created --> updated\n  updated --> archived\n  archived --> deleted\n  deleted --> [*]";

  const dependencyGraphMermaid = [
    "flowchart LR",
    ...input.entities.map((e) => `  ${safe(e.id)}["${escape(e.name)}"]`),
    ...input.relationships.map(
      (r) => `  ${safe(r.fromEntityId)} --> ${safe(r.toEntityId)}`,
    ),
  ].join("\n");

  return {
    overview,
    entityGraphMermaid,
    aggregateGraphMermaid,
    ownershipGraphMermaid,
    lifecycleDiagramMermaid,
    dependencyGraphMermaid,
    storageLayers: defaultStorageLayers(),
  };
}

function defaultStorageLayers(): StorageLayerSpec[] {
  return [
    {
      id: "operational",
      name: "Operational Store",
      purpose: "Authoritative write model for transactional domain state",
      notes: "Architecture only — no vendor or schema binding",
    },
    {
      id: "read",
      name: "Read Store",
      purpose: "Projected read models for queries and dashboards",
      notes: "Derived from Domain Model queries",
    },
    {
      id: "cache",
      name: "Cache Layer",
      purpose: "Hot-path acceleration for frequent reads",
      notes: "Strategy only — no implementation",
    },
    {
      id: "search",
      name: "Search Layer",
      purpose: "Search-oriented projections",
      notes: "Architecture placeholder for search read models",
    },
    {
      id: "analytics",
      name: "Analytics Layer",
      purpose: "Analytical and reporting projections",
      notes: "No warehouse vendor selection here",
    },
    {
      id: "archive",
      name: "Archive Layer",
      purpose: "Cold storage for archived entity states",
      notes: "Aligned with entity lifecycle archived stage",
    },
    {
      id: "backup",
      name: "Backup Strategy",
      purpose: "Recovery point / recovery time objectives",
      notes: "Policy-level only",
    },
    {
      id: "retention",
      name: "Retention Strategy",
      purpose: "Retention and purge boundaries per entity lifecycle",
      notes: "Grounded in compliance constraints when present",
    },
  ];
}

function groupByContext(
  entities: DatabaseEntitySpec[],
): Array<[string, DatabaseEntitySpec[]]> {
  const map = new Map<string, DatabaseEntitySpec[]>();
  for (const e of entities) {
    const key = e.ownerContextName || e.ownerContextId || "Unknown";
    const list = map.get(key) ?? [];
    list.push(e);
    map.set(key, list);
  }
  return [...map.entries()];
}

function cardinality(type: string): string {
  switch (type) {
    case "one_to_one":
      return "||--||";
    case "one_to_many":
      return "||--|{";
    case "many_to_many":
      return "}|--|{";
    case "composition":
      return "||--|{";
    case "aggregation":
      return "||--o{";
    case "inheritance":
      return "||--||";
    default:
      return "||--||";
  }
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function safeStage(stage: string): string {
  return stage.replace(/[^a-zA-Z0-9]/g, "_") || "stage";
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
