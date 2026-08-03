import type { BlueprintPayload } from "@/lib/brain/types";
import type { IntelligencePayload } from "@/lib/intelligence";
import {
  applyIntelligenceToPackage,
  enrichPackageRequirements,
} from "./intelligence";
import {
  blueprintVersionOf,
  buildSourceInventory,
  buildTraceabilityMatrix,
  diffPackages,
  intelligenceVersionOf,
  source,
} from "./traceability";
import type {
  Assumption,
  BusinessConstraint,
  PackageHistoryEvent,
  RequirementsPackagePayload,
  TechnicalConstraint,
} from "./types";

/**
 * Ingest Blueprint + Intelligence into a Requirements Package, then enrich
 * and run Requirements Intelligence (SPRINT_02). Never selects technologies.
 */
export function ingestRequirementsPackage(input: {
  id: string;
  projectId: string;
  version: number;
  blueprint: BlueprintPayload;
  intelligence: IntelligencePayload | null;
  previous: RequirementsPackagePayload | null;
}): RequirementsPackagePayload {
  const createdAt = new Date().toISOString();
  const blueprintVersion = blueprintVersionOf(input.blueprint);
  const intelligenceVersion = intelligenceVersionOf(input.intelligence);
  const sourceInventory = buildSourceInventory(
    input.blueprint,
    input.intelligence,
  );

  const seededFunctional = seedFunctional(input.blueprint, input.intelligence);
  const seededNonFunctional = seedNonFunctional(
    input.blueprint,
    input.intelligence,
  );
  const { functional, nonFunctional } = enrichPackageRequirements({
    functional: seededFunctional,
    nonFunctional: seededNonFunctional,
  });

  const businessConstraints = seedBusinessConstraints(
    input.blueprint,
    input.intelligence,
  );
  const technicalConstraints = seedTechnicalConstraints(
    input.blueprint,
    input.intelligence,
  );
  const assumptions = seedAssumptions(input.blueprint, input.intelligence);

  const dependencies: RequirementsPackagePayload["dependencies"] = [];
  const acceptance: RequirementsPackagePayload["acceptance"] = [];
  const risks: RequirementsPackagePayload["risks"] = [];

  const history: PackageHistoryEvent[] = [
    ...(input.previous?.history ?? []).slice(0, 40),
    {
      id: crypto.randomUUID(),
      action: input.previous ? "regenerated" : "created",
      note: input.previous
        ? `Regenerated package as v${input.version} from Blueprint + Intelligence`
        : `Created package v${input.version} from Blueprint + Intelligence`,
      createdAt,
    },
  ];

  const partial = {
    id: input.id,
    projectId: input.projectId,
    startupName: input.blueprint.startupName,
    version: input.version,
    status: "draft" as const,
    blueprintVersion,
    intelligenceVersion,
    createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    functional,
    nonFunctional,
    businessConstraints,
    technicalConstraints,
    assumptions,
    dependencies,
    acceptance,
    risks,
    sourceInventory,
    history,
    intelligence: null,
  };

  const traceability = buildTraceabilityMatrix(partial);
  const withTrace = { ...partial, traceability };
  const withIntel = applyIntelligenceToPackage({
    ...withTrace,
    diff: {
      fromVersion: null,
      toVersion: input.version,
      summary: "",
      addedIds: [],
      removedIds: [],
      changedIds: [],
    },
  });

  const diff = diffPackages(input.previous, withIntel);
  diff.enrichmentNotes = [
    `Completeness ${withIntel.intelligence?.completeness.score ?? 0}`,
    `Conflicts ${withIntel.intelligence?.conflicts.length ?? 0}`,
    `Coverage ${withIntel.intelligence?.coverage.overallPercent ?? 0}%`,
  ];

  return {
    ...withIntel,
    diff,
  };
}

/**
 * Re-run enrichment + intelligence on an existing package (no Blueprint fetch).
 * Used to produce a new version from stored requirements only.
 */
export function reenrichRequirementsPackage(
  previous: RequirementsPackagePayload,
  next: { id: string; version: number },
): RequirementsPackagePayload {
  const createdAt = new Date().toISOString();
  const { functional, nonFunctional } = enrichPackageRequirements({
    functional: previous.functional.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      priority: r.priority,
      acceptanceCriteria: r.acceptanceCriteria,
      status: r.status,
      sources: r.sources,
      dependencies: r.dependencies,
    })),
    nonFunctional: previous.nonFunctional.map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      description: r.description,
      measurableTarget: r.measurableTarget,
      priority: r.priority,
      status: r.status,
      sources: r.sources,
    })),
  });

  const partial: RequirementsPackagePayload = {
    ...previous,
    id: next.id,
    version: next.version,
    status: "draft",
    functional,
    nonFunctional,
    approvedAt: null,
    createdAt,
    updatedAt: createdAt,
    intelligence: null,
    history: [
      ...previous.history,
      {
        id: crypto.randomUUID(),
        action: "enriched" as const,
        note: `Enrichment pass produced v${next.version}`,
        createdAt,
      },
    ].slice(-50),
    diff: {
      fromVersion: previous.version,
      toVersion: next.version,
      summary: "",
      addedIds: [],
      removedIds: [],
      changedIds: [],
    },
  };

  const traceability = buildTraceabilityMatrix(partial);
  const withIntel = applyIntelligenceToPackage({ ...partial, traceability });
  const diff = diffPackages(previous, withIntel);
  diff.enrichmentNotes = [
    `Completeness ${previous.intelligence?.completeness.score ?? "—"} → ${withIntel.intelligence?.completeness.score ?? 0}`,
    `Conflicts ${previous.intelligence?.conflicts.length ?? 0} → ${withIntel.intelligence?.conflicts.length ?? 0}`,
    `Coverage ${previous.intelligence?.coverage.overallPercent ?? 0}% → ${withIntel.intelligence?.coverage.overallPercent ?? 0}%`,
  ];

  return { ...withIntel, diff };
}

function seedFunctional(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
) {
  const features = blueprint.technical?.recommendedFeatures ?? [];
  return features.slice(0, 12).map((feature, index) => {
    const missing = intelligence?.missingFeatures.find((m) =>
      feature.name.toLowerCase().includes(m.name.toLowerCase().slice(0, 6)),
    );
    return {
      id: `FR-${String(index + 1).padStart(3, "0")}`,
      priority: feature.priority,
      title: feature.name,
      description: feature.description,
      acceptanceCriteria: [
        `${feature.name} is available to the intended role`,
        `Primary flow for ${feature.name} completes without error`,
      ],
      status: "proposed" as const,
      sources: [
        source(
          "blueprint",
          "technical",
          "blueprint.technical.recommendedFeatures",
          feature.name,
        ),
        source(
          "intelligence",
          missing ? "missing" : "validation",
          missing
            ? "intelligence.missingFeatures"
            : "intelligence.validation",
          missing?.name ?? "Feature coverage validation",
        ),
      ],
    };
  });
}

function seedNonFunctional(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
) {
  const items: Array<{
    id: string;
    category: string;
    title: string;
    description: string;
    measurableTarget: string;
    priority: "P0" | "P1" | "P2" | "P3";
    status: "proposed";
    sources: ReturnType<typeof source>[];
  }> = [];
  const readiness = intelligence?.readiness;

  if (blueprint.architecture?.authentication) {
    items.push({
      id: "NFR-001",
      category: "Security",
      title: "Authentication posture",
      description:
        "System must enforce an authentication approach consistent with Blueprint architecture guidance.",
      measurableTarget:
        "100% of private routes require authenticated session; auth failure rate < 1% of attempts in staging soak",
      priority: "P0",
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "architecture",
          "blueprint.architecture.authentication",
          blueprint.architecture.authentication.slice(0, 120),
        ),
        source(
          "intelligence",
          "readiness",
          "intelligence.readiness.security",
          readiness ? `security score ${readiness.security}` : "security readiness",
        ),
      ],
    });
  }

  if (readiness) {
    items.push({
      id: "NFR-002",
      category: "Scalability",
      title: "Launch-scale readiness floor",
      description:
        "Non-functional readiness must not regress below Intelligence launch/scalability signals without an explicit constraint waiver.",
      measurableTarget: `Maintain architecture readiness ≥ ${Math.max(40, readiness.architecture - 10)} and launch readiness ≥ ${Math.max(40, readiness.launch - 10)} through MVP`,
      priority: "P1",
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "roadmap",
          "blueprint.roadmap",
          blueprint.roadmap?.estimatedTimeline?.slice(0, 100),
        ),
        source(
          "intelligence",
          "readiness",
          "intelligence.readiness",
          `architecture ${readiness.architecture}, launch ${readiness.launch}`,
        ),
      ],
    });
  }

  items.push({
    id: "NFR-003",
    category: "Observability",
    title: "Operational visibility",
    description:
      "Production systems require logging and monitoring signals called out by Intelligence gaps when missing.",
    measurableTarget:
      "Error tracking + structured logs covering ≥ 95% of API 5xx within 5 minutes of occurrence",
    priority: "P1",
    status: "proposed",
    sources: [
      source(
        "blueprint",
        "architecture",
        "blueprint.architecture",
        "architecture baseline",
      ),
      source(
        "intelligence",
        "missing",
        "intelligence.missingFeatures",
        intelligence?.missingFeatures
          .filter((m) => /log|monitor|error/i.test(m.name))
          .map((m) => m.name)
          .join(", ") || "observability gaps",
      ),
    ],
  });

  return items;
}

function seedBusinessConstraints(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
): BusinessConstraint[] {
  const items: BusinessConstraint[] = [];

  if (blueprint.pricing) {
    items.push({
      id: "BC-001",
      category: "Budget",
      statement: `Fixed-price engagement envelope of ${blueprint.pricing.currency} ${blueprint.pricing.estimatedFixedPrice} as estimated in Blueprint pricing.`,
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "pricing",
          "blueprint.pricing.estimatedFixedPrice",
          String(blueprint.pricing.estimatedFixedPrice),
        ),
        source(
          "intelligence",
          "readiness",
          "intelligence.readiness.funding",
          intelligence
            ? `funding score ${intelligence.readiness.funding}`
            : "funding readiness",
        ),
      ],
    });
  }

  if (blueprint.roadmap?.estimatedTimeline) {
    items.push({
      id: "BC-002",
      category: "Timeline",
      statement: `Delivery timeline constrained by roadmap estimate: ${blueprint.roadmap.estimatedTimeline}`,
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "roadmap",
          "blueprint.roadmap.estimatedTimeline",
          blueprint.roadmap.estimatedTimeline,
        ),
        source(
          "intelligence",
          "risks",
          "intelligence.risks",
          intelligence?.risks.find((r) => r.category === "timeline")?.title ??
            "timeline risk",
        ),
      ],
    });
  }

  return items;
}

function seedTechnicalConstraints(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
): TechnicalConstraint[] {
  const items: TechnicalConstraint[] = [];
  const integrations = blueprint.technical?.integrationNeeds ?? [];

  if (integrations.length) {
    items.push({
      id: "TC-001",
      category: "Integrations",
      statement: `Required integrations implied by Blueprint: ${integrations.join(", ")}`,
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "technical",
          "blueprint.technical.integrationNeeds",
          integrations.join(", "),
        ),
        source(
          "intelligence",
          "validation",
          "intelligence.validation",
          intelligence
            ? `validation score ${intelligence.validation.score}`
            : "validation",
        ),
      ],
    });
  }

  if (blueprint.architecture?.payments) {
    items.push({
      id: "TC-002",
      category: "Payments",
      statement: `Payment capability constraint from architecture: ${blueprint.architecture.payments}`,
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "architecture",
          "blueprint.architecture.payments",
          blueprint.architecture.payments.slice(0, 120),
        ),
        source(
          "intelligence",
          "validation",
          "intelligence.validation.issues",
          "payments / marketplace consistency checks",
        ),
      ],
    });
  }

  return items;
}

function seedAssumptions(
  blueprint: BlueprintPayload,
  intelligence: IntelligencePayload | null,
): Assumption[] {
  const items: Assumption[] = [
    {
      id: "ASM-001",
      statement:
        "Blueprint sections present at ingestion time remain the authoritative product intent until a new Blueprint version is produced.",
      status: "proposed",
      sources: [
        source("blueprint", "business", "blueprint.business", "business baseline"),
        source(
          "intelligence",
          "health",
          "intelligence.health",
          intelligence
            ? `health ${intelligence.health.healthStatus}`
            : "health",
        ),
      ],
    },
  ];

  if (!blueprint.architecture?.notifications) {
    items.push({
      id: "ASM-002",
      statement:
        "Notification channel details are not fully specified; Engineering Brain must treat notification provider choice as undecided until Requirements SPRINT_03 expands constraints.",
      status: "proposed",
      sources: [
        source(
          "blueprint",
          "architecture",
          "blueprint.architecture.notifications",
          "unspecified",
        ),
        source(
          "intelligence",
          "missing",
          "intelligence.missingFeatures",
          "Notifications",
        ),
      ],
    });
  }

  return items;
}
