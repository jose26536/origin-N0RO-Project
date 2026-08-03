import type {
  AggregateSpec,
  DatabaseArchitecturePackage,
  DatabaseEntitySpec,
  DatabaseRelationshipSpec,
  ReadinessDimension,
  ReadModelSpec,
} from "./types";

export function computeDatabaseReadiness(input: {
  entities: DatabaseEntitySpec[];
  aggregates: AggregateSpec[];
  relationships: DatabaseRelationshipSpec[];
  readModels: ReadModelSpec[];
  cycles: string[][];
  architecture: DatabaseArchitecturePackage;
  validationErrorCount: number;
}): { overall: number; dimensions: ReadinessDimension[] } {
  const n = input.entities.length || 1;
  const owned = input.entities.filter((e) => e.ownerContextId).length;
  const withLifecycle = input.entities.filter((e) => e.lifecycle.length >= 4)
    .length;
  const avgRels = input.relationships.length / n;

  const dimensions: ReadinessDimension[] = [
    {
      id: "consistency",
      label: "Consistency",
      score: clamp(
        100 - input.cycles.length * 20 - input.validationErrorCount * 8,
      ),
      explanation:
        "Penalizes circular relations and validation errors against the Domain Model.",
    },
    {
      id: "normalization",
      label: "Normalization",
      score: clamp(
        70 +
          input.entities.filter((e) => e.kind === "value_object").length * 3 -
          Math.max(0, avgRels - 3) * 5,
      ),
      explanation:
        "Value objects and moderate relationship fan-out improve logical normalization posture.",
    },
    {
      id: "ownership",
      label: "Ownership",
      score: clamp((owned / n) * 100),
      explanation: `${owned}/${n} entities have bounded-context ownership.`,
    },
    {
      id: "complexity",
      label: "Complexity",
      score: clamp(
        input.entities.length * 3 +
          input.relationships.length * 2 +
          input.aggregates.length * 4,
      ),
      explanation:
        "Entity, relationship, and aggregate counts drive architectural complexity.",
    },
    {
      id: "scalability",
      label: "Scalability",
      score: clamp(
        50 +
          input.architecture.storageLayers.length * 4 +
          input.readModels.length * 2 -
          input.cycles.length * 10,
      ),
      explanation:
        "Storage-layer completeness and read-model coverage support scale; cycles reduce it.",
    },
    {
      id: "data_cohesion",
      label: "Data Cohesion",
      score: clamp(
        (withLifecycle / n) * 50 +
          (input.aggregates.length / Math.max(1, n)) * 50,
      ),
      explanation:
        "Lifecycle completeness and aggregate clustering indicate cohesive data units.",
    },
    {
      id: "confidence",
      label: "Confidence",
      score: clamp(
        45 +
          (owned / n) * 30 +
          Math.min(20, input.readModels.length * 3) -
          input.validationErrorCount * 5,
      ),
      explanation:
        "Ownership coverage, read models, and low validation error counts increase confidence.",
    },
  ];

  const overall = Math.round(
    dimensions
      .filter((d) =>
        ["consistency", "ownership", "scalability", "confidence"].includes(
          d.id,
        ),
      )
      .reduce((s, d) => s + d.score, 0) / 4,
  );

  return { overall, dimensions };
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
