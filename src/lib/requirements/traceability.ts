import type { BlueprintPayload } from "@/lib/brain/types";
import type { IntelligencePayload } from "@/lib/intelligence";
import type {
  SourceInventoryItem,
  TraceSource,
  TraceabilityMatrix,
  TraceabilityRow,
  RequirementsPackagePayload,
} from "./types";

export function blueprintVersionOf(blueprint: BlueprintPayload): string {
  return `bp-${blueprint.projectId.slice(0, 8)}-${blueprint.status}`;
}

export function intelligenceVersionOf(
  intelligence: IntelligencePayload | null,
): string {
  if (!intelligence) return "intel-none";
  return `intel-v${intelligence.health.version}`;
}

export function buildSourceInventory(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
): SourceInventoryItem[] {
  const items: SourceInventoryItem[] = [
    {
      layer: "blueprint",
      section: "business",
      ref: "blueprint.business",
      label: "Business analysis",
      present: Boolean(blueprint.business),
    },
    {
      layer: "blueprint",
      section: "technical",
      ref: "blueprint.technical",
      label: "Technical / product features",
      present: Boolean(blueprint.technical),
    },
    {
      layer: "blueprint",
      section: "product",
      ref: "blueprint.product",
      label: "Product / UX planning",
      present: Boolean(blueprint.product),
    },
    {
      layer: "blueprint",
      section: "architecture",
      ref: "blueprint.architecture",
      label: "Architecture",
      present: Boolean(blueprint.architecture),
    },
    {
      layer: "blueprint",
      section: "database",
      ref: "blueprint.database",
      label: "Database design",
      present: Boolean(blueprint.database),
    },
    {
      layer: "blueprint",
      section: "api",
      ref: "blueprint.api",
      label: "API design",
      present: Boolean(blueprint.api),
    },
    {
      layer: "blueprint",
      section: "roadmap",
      ref: "blueprint.roadmap",
      label: "Roadmap",
      present: Boolean(blueprint.roadmap),
    },
    {
      layer: "blueprint",
      section: "pricing",
      ref: "blueprint.pricing",
      label: "Pricing",
      present: Boolean(blueprint.pricing),
    },
    {
      layer: "intelligence",
      section: "validation",
      ref: "intelligence.validation",
      label: "Validation report",
      present: Boolean(intelligence?.validation),
    },
    {
      layer: "intelligence",
      section: "risks",
      ref: "intelligence.risks",
      label: "Risk register",
      present: Boolean(intelligence?.risks?.length),
    },
    {
      layer: "intelligence",
      section: "readiness",
      ref: "intelligence.readiness",
      label: "Readiness scores",
      present: Boolean(intelligence?.readiness),
    },
    {
      layer: "intelligence",
      section: "missing",
      ref: "intelligence.missingFeatures",
      label: "Missing features",
      present: Boolean(intelligence?.missingFeatures?.length),
    },
    {
      layer: "intelligence",
      section: "architecture_review",
      ref: "intelligence.architectureReview",
      label: "Architecture review",
      present: Boolean(intelligence?.architectureReview),
    },
    {
      layer: "intelligence",
      section: "health",
      ref: "intelligence.health",
      label: "Blueprint health",
      present: Boolean(intelligence?.health),
    },
  ];
  return items;
}

export function source(
  layer: TraceSource["layer"],
  section: string,
  ref: string,
  excerpt?: string,
): TraceSource {
  return { layer, section, ref, excerpt };
}

type Traceable = {
  id: string;
  title?: string;
  statement?: string;
  sources: TraceSource[];
};

function row(
  section: TraceabilityRow["section"],
  item: Traceable,
  titleFallback: string,
): TraceabilityRow {
  const blueprintSources = item.sources.filter((s) => s.layer === "blueprint");
  const intelligenceSources = item.sources.filter(
    (s) => s.layer === "intelligence",
  );
  const complete =
    blueprintSources.length > 0 && intelligenceSources.length > 0;
  return {
    requirementId: item.id,
    section,
    title: item.title ?? item.statement ?? titleFallback,
    blueprintSources,
    intelligenceSources,
    complete,
    defect: complete
      ? undefined
      : !blueprintSources.length && !intelligenceSources.length
        ? "Missing Blueprint and Blueprint Intelligence sources"
        : !blueprintSources.length
          ? "Missing Blueprint source"
          : "Missing Blueprint Intelligence source",
  };
}

/**
 * Enforcement for P3/P5: every requirement must trace to both layers.
 */
export function buildTraceabilityMatrix(
  pkg: Pick<
    RequirementsPackagePayload,
    | "functional"
    | "nonFunctional"
    | "businessConstraints"
    | "technicalConstraints"
    | "assumptions"
    | "dependencies"
    | "acceptance"
    | "risks"
  >,
): TraceabilityMatrix {
  const rows: TraceabilityRow[] = [
    ...pkg.functional.map((r) =>
      row("functional", { ...r, title: r.title }, r.id),
    ),
    ...pkg.nonFunctional.map((r) =>
      row("non_functional", { ...r, title: r.title }, r.id),
    ),
    ...pkg.businessConstraints.map((r) =>
      row(
        "business_constraint",
        { id: r.id, statement: r.statement, sources: r.sources },
        r.id,
      ),
    ),
    ...pkg.technicalConstraints.map((r) =>
      row(
        "technical_constraint",
        { id: r.id, statement: r.statement, sources: r.sources },
        r.id,
      ),
    ),
    ...pkg.assumptions.map((r) =>
      row(
        "assumption",
        { id: r.id, statement: r.statement, sources: r.sources },
        r.id,
      ),
    ),
    ...pkg.dependencies.map((r) =>
      row(
        "dependency",
        { id: r.id, title: r.name, sources: r.sources },
        r.id,
      ),
    ),
    ...pkg.acceptance.map((r) =>
      row(
        "acceptance",
        { id: r.id, statement: r.statement, sources: r.sources },
        r.id,
      ),
    ),
    ...pkg.risks.map((r) =>
      row("risk", { id: r.id, title: r.title, sources: r.sources }, r.id),
    ),
  ];

  const completeCount = rows.filter((r) => r.complete).length;
  const defectCount = rows.length - completeCount;
  const coveragePercent =
    rows.length === 0 ? 100 : Math.round((completeCount / rows.length) * 100);

  return { rows, completeCount, defectCount, coveragePercent };
}

export function collectRequirementIds(
  pkg: Pick<
    RequirementsPackagePayload,
    | "functional"
    | "nonFunctional"
    | "businessConstraints"
    | "technicalConstraints"
    | "assumptions"
    | "dependencies"
    | "acceptance"
    | "risks"
  >,
): string[] {
  return [
    ...pkg.functional.map((r) => r.id),
    ...pkg.nonFunctional.map((r) => r.id),
    ...pkg.businessConstraints.map((r) => r.id),
    ...pkg.technicalConstraints.map((r) => r.id),
    ...pkg.assumptions.map((r) => r.id),
    ...pkg.dependencies.map((r) => r.id),
    ...pkg.acceptance.map((r) => r.id),
    ...pkg.risks.map((r) => r.id),
  ];
}

export function diffPackages(
  previous: RequirementsPackagePayload | null,
  next: Omit<RequirementsPackagePayload, "diff" | "traceability"> & {
    traceability?: TraceabilityMatrix;
  },
): RequirementsPackagePayload["diff"] {
  const prevIds = previous ? new Set(collectRequirementIds(previous)) : new Set<string>();
  const nextIds = new Set(collectRequirementIds(next));
  const addedIds = [...nextIds].filter((id) => !prevIds.has(id));
  const removedIds = [...prevIds].filter((id) => !nextIds.has(id));
  const changedIds: string[] = [];

  if (previous) {
    for (const id of nextIds) {
      if (!prevIds.has(id)) continue;
      const prevBlob = JSON.stringify(findById(previous, id));
      const nextBlob = JSON.stringify(findById(next, id));
      if (prevBlob !== nextBlob) changedIds.push(id);
    }
  }

  const summary =
    previous == null
      ? `Initial package v${next.version} with ${nextIds.size} requirement record(s).`
      : `v${previous.version} → v${next.version}: +${addedIds.length} / −${removedIds.length} / ~${changedIds.length}`;

  return {
    fromVersion: previous?.version ?? null,
    toVersion: next.version,
    summary,
    addedIds,
    removedIds,
    changedIds,
  };
}

function findById(
  pkg: Pick<
    RequirementsPackagePayload,
    | "functional"
    | "nonFunctional"
    | "businessConstraints"
    | "technicalConstraints"
    | "assumptions"
    | "dependencies"
    | "acceptance"
    | "risks"
  >,
  id: string,
) {
  return (
    pkg.functional.find((r) => r.id === id) ??
    pkg.nonFunctional.find((r) => r.id === id) ??
    pkg.businessConstraints.find((r) => r.id === id) ??
    pkg.technicalConstraints.find((r) => r.id === id) ??
    pkg.assumptions.find((r) => r.id === id) ??
    pkg.dependencies.find((r) => r.id === id) ??
    pkg.acceptance.find((r) => r.id === id) ??
    pkg.risks.find((r) => r.id === id) ??
    null
  );
}
