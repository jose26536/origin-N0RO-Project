import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { discoverDatabaseModel } from "./discover";
import { buildDatabaseArchitecture } from "./architecture";
import { computeDatabaseReadiness } from "./readiness";
import { validateDatabasePackage } from "./validation";
import { buildDatabaseRoadmap } from "./roadmap";
import type {
  DatabasePackageInputs,
  DatabasePackagePayload,
} from "./types";

const BANNED = [
  /CREATE\s+TABLE/i,
  /ALTER\s+TABLE/i,
  /CREATE\s+INDEX/i,
  /CREATE\s+TRIGGER/i,
  /CREATE\s+PROCEDURE/i,
  /prisma\./i,
  /model\s+\w+\s*\{/,
  /datasource\s+/i,
  /generator\s+client/i,
  /@@index/i,
  /@@unique/i,
];

export type GenerateDatabasePackageResult = {
  package: Omit<
    DatabasePackagePayload,
    | "id"
    | "version"
    | "status"
    | "history"
    | "comments"
    | "createdAt"
    | "updatedAt"
    | "approvedAt"
    | "supersedes"
    | "exports"
  >;
  uagErrors: string[];
  uagWarnings: string[];
};

/**
 * Build the Database Architecture Package.
 * Every file artifact is created exclusively via createArtifactsViaUag().
 */
export function generateDatabasePackage(
  input: DatabasePackageInputs,
): GenerateDatabasePackageResult {
  const discovered = discoverDatabaseModel(input.domainModel);

  const architecture = buildDatabaseArchitecture({
    startupName: input.startupName,
    entities: discovered.entities,
    aggregates: discovered.aggregates,
    relationships: discovered.relationships,
    lifecycles: discovered.lifecycles,
    engineeringSession: input.engineeringSession,
  });

  const validation = validateDatabasePackage({
    entities: discovered.entities,
    relationships: discovered.relationships,
    readModels: discovered.readModels,
    cycles: discovered.cycles,
    prerequisitesOk: true,
    missingPrerequisites: [],
  });

  const readiness = computeDatabaseReadiness({
    entities: discovered.entities,
    aggregates: discovered.aggregates,
    relationships: discovered.relationships,
    readModels: discovered.readModels,
    cycles: discovered.cycles,
    architecture,
    validationErrorCount: validation.filter((v) => v.severity === "error")
      .length,
  });

  const roadmap = buildDatabaseRoadmap({
    entities: discovered.entities,
    buildPlan: input.buildPlan,
  });

  const packageJson = {
    name: `${slug(input.startupName)}-database-package`,
    kind: "n0ro.database_architecture_package",
    startupName: input.startupName,
    entityCount: discovered.entities.length,
    relationshipCount: discovered.relationships.length,
    readiness: readiness.overall,
    domainModelVersion: input.domainModel.version,
    backendPackageVersion: input.backendPackage.version,
    buildPlanVersion: input.buildPlan.version,
    uagSessionVersion: input.uagSessionVersion,
  };

  const dataArchitectureMd = [
    architecture.overview,
    "",
    "## Storage Strategy (architecture only)",
    ...architecture.storageLayers.map(
      (l) => `- **${l.name}**: ${l.purpose} — ${l.notes}`,
    ),
    "",
    "## Entity Graph",
    "```mermaid",
    architecture.entityGraphMermaid,
    "```",
    "",
    "## Aggregate Graph",
    "```mermaid",
    architecture.aggregateGraphMermaid,
    "```",
    "",
    "## Ownership Graph",
    "```mermaid",
    architecture.ownershipGraphMermaid,
    "```",
  ].join("\n");

  const entityMapMd = [
    "# Entity Map",
    "",
    ...discovered.entities.map(
      (e) =>
        `- **${e.name}** (${e.kind}) — owner: ${e.ownerContextName}; fields: ${e.fieldCount}; rules: ${e.businessRuleIds.length}`,
    ),
  ].join("\n");

  const aggregateMapMd = [
    "# Aggregate Map",
    "",
    ...discovered.aggregates.map(
      (a) =>
        `- **${a.rootName}** — members: ${a.memberEntityIds.join(", ") || "none"}`,
    ),
    discovered.aggregates.length === 0 ? "- No aggregate roots in Domain Model" : "",
  ].join("\n");

  const relationshipsMd = [
    "# Relationships",
    "",
    ...discovered.relationships.map(
      (r) =>
        `- ${r.id}: ${r.fromEntityId} —${r.type}→ ${r.toEntityId} (${r.label})`,
    ),
    "",
    "## Dependency Graph",
    "```mermaid",
    architecture.dependencyGraphMermaid,
    "```",
  ].join("\n");

  const storageMd = [
    "# Storage Strategy",
    "",
    "Vendor-neutral architecture layers only.",
    "",
    ...architecture.storageLayers.map(
      (l) => `## ${l.name}\n\n${l.purpose}\n\n_${l.notes}_\n`,
    ),
  ].join("\n");

  const readModelsMd = [
    "# Read Models (architecture only)",
    "",
    "No SQL projections — architectural descriptions from Domain Model queries.",
    "",
    ...discovered.readModels.map(
      (rm) =>
        `- **${rm.name}** (${rm.kind}) — ${rm.description}; entities: ${rm.relatedEntityIds.join(", ") || "—"}`,
    ),
    discovered.readModels.length === 0 ? "- None discovered" : "",
  ].join("\n");

  const lifecycleMd = [
    "# Entity Lifecycle",
    "",
    "```mermaid",
    architecture.lifecycleDiagramMermaid,
    "```",
    "",
    ...discovered.lifecycles.map(
      (l) =>
        `- **${l.entityName}**: ${l.stages.join(" → ")}; retention: ${l.retention}; audit: ${l.audit}`,
    ),
  ].join("\n");

  const validationMd = [
    "# Validation",
    "",
    ...validation.map((v) => `- [${v.severity}/${v.type}] ${v.message}`),
    validation.length === 0 ? "- No issues" : "",
  ].join("\n");

  const roadmapMd = [
    "# Database Architecture Roadmap",
    "",
    ...roadmap.map(
      (r) =>
        `${r.order}. **${r.title}** (${r.phaseName ?? "unscoped"}) — ${r.focus}`,
    ),
  ].join("\n");

  const readme = [
    `# Database Package — ${input.startupName}`,
    "",
    "Production-ready **database architecture package**.",
    "",
    "This package does **not** include SQL, Prisma schemas, migrations, indexes, triggers, stored procedures, or seeds.",
    "All files are generated through the Universal Artifact Generator.",
    "",
    `Entities: ${discovered.entities.length}`,
    `Relationships: ${discovered.relationships.length}`,
    `Readiness: ${readiness.overall}`,
    `Validation issues: ${validation.length}`,
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "database-package",
      type: "folder",
      path: "database-package",
      generator: "database",
      phase: "PH-001",
      folderMode: "merge",
    },
    md("README.md", "database-package/README.md", readme),
    md("data-architecture.md", "database-package/data-architecture.md", dataArchitectureMd),
    md("entity-map.md", "database-package/entity-map.md", entityMapMd),
    md("aggregate-map.md", "database-package/aggregate-map.md", aggregateMapMd),
    md("relationships.md", "database-package/relationships.md", relationshipsMd),
    md("storage-strategy.md", "database-package/storage-strategy.md", storageMd),
    md("read-models.md", "database-package/read-models.md", readModelsMd),
    md("lifecycle.md", "database-package/lifecycle.md", lifecycleMd),
    md("validation.md", "database-package/validation.md", validationMd),
    md("roadmap.md", "database-package/roadmap.md", roadmapMd),
    {
      name: "database-package.json",
      type: "configuration",
      path: "database-package/database-package.json",
      generator: "database",
      phase: "PH-001",
      templateFormat: "json",
      templateBody: JSON.stringify(packageJson, null, 2),
    },
  ];

  const viaUag = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-001",
    generator: "database",
    instructions,
    sourceRequirementIds: discovered.entities
      .flatMap((e) => e.relatedRequirements)
      .slice(0, 80),
    sourceUseCaseIds: discovered.entities
      .flatMap((e) => e.relatedUseCases)
      .slice(0, 80),
    sourceDomainEntityIds: discovered.entities.map((e) => e.id).slice(0, 80),
    engineeringDecisionIds: [
      input.engineeringSession.databaseArchitecture?.id,
    ].filter((x): x is string => Boolean(x)),
    buildPlanPhaseId: "PH-001",
  });

  assertNoImplementation(
    viaUag.artifacts.map((a) => a.content ?? "").join("\n"),
  );

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      backendPackageId: input.backendPackage.id,
      backendPackageVersion: input.backendPackage.version,
      domainModelId: input.domainModel.id,
      domainModelVersion: input.domainModel.version,
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      entities: discovered.entities,
      aggregates: discovered.aggregates,
      valueObjects: discovered.valueObjects,
      relationships: discovered.relationships,
      readModels: discovered.readModels,
      writeModels: discovered.writeModels,
      events: discovered.events,
      commands: discovered.commands,
      queries: discovered.queries,
      lifecycles: discovered.lifecycles,
      architecture,
      readiness,
      roadmap,
      validation: [
        ...validation,
        ...viaUag.errors.map((message) => ({
          id: crypto.randomUUID(),
          severity: "error" as const,
          type: "missing_prerequisite" as const,
          message: `UAG: ${message}`,
          entityId: null,
        })),
      ],
      cycles: discovered.cycles,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportDatabasePackageArtifacts(
  payload: DatabasePackagePayload,
  format: ExportFormat,
) {
  return exportArtifacts({
    format,
    projectId: payload.projectId,
    artifacts: payload.artifacts,
    manifest: {
      version: payload.version,
      generatedAt: new Date().toISOString(),
      projectId: payload.projectId,
      phase: "PH-001",
      generator: "database",
      artifacts: payload.artifacts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        path: a.metadata.path,
        version: a.version,
        checksum: a.checksum,
        generator: String(a.generator),
        phase: a.phase,
        dependencies: a.dependencies,
      })),
      dependencies: payload.relationships.map((r) => ({
        from: r.fromEntityId,
        to: r.toEntityId,
      })),
    },
  });
}

function md(
  name: string,
  path: string,
  body: string,
): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "database",
    phase: "PH-001",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Database Package Generator produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  );
}
