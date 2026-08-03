import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleProductionFactory } from "./assemble";
import type {
  ProductionArtifact,
  ProductionFactoryInputs,
  ProductionFactoryPayload,
  ProductionSnapshot,
} from "./types";

export function generateProductionFactory(input: ProductionFactoryInputs): {
  package: Omit<
    ProductionFactoryPayload,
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
} {
  const snapshot = assembleProductionFactory(input);
  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    snapshot,
  });

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      projectSpecificationId: input.projectSpecification.id,
      projectSpecificationVersion: input.projectSpecification.version,
      implementationFactoryId: input.implementationFactory.id,
      implementationFactoryVersion: input.implementationFactory.version,
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportProductionFactoryArtifacts(
  payload: ProductionFactoryPayload,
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
      phase: "PH-PROD",
      generator: "documentation",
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
      dependencies: payload.snapshot.plans.map((p) => ({
        from: p.provider,
        to: p.id,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: ProductionSnapshot;
}) {
  const { startupName, snapshot: s } = input;
  const readinessMd = [
    `# Production Readiness — ${startupName}`,
    "",
    `Score: **${s.readiness.score}** · PASS=${s.readiness.pass}`,
    "",
    s.readiness.explanation,
    "",
    ...s.readiness.dimensions.map(
      (d) => `- ${d.label}: ${d.score} (${d.note})`,
    ),
    "",
    "## Validation",
    `- build: ${s.validation.build}`,
    `- tests: ${s.validation.tests}`,
    `- security: ${s.validation.security}`,
    `- coverage: ${s.validation.coverage}`,
    `- docker: ${s.validation.docker}`,
    `- cicd: ${s.validation.cicd}`,
    "",
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    folder("production", "production"),
    folder("docker", "production/docker"),
    folder("kubernetes", "production/kubernetes"),
    folder("helm", "production/helm"),
    folder("platforms", "production/platforms"),
    folder("cicd", "production/cicd"),
    folder("env", "production/env"),
    folder("infrastructure", "production/infrastructure"),
    folder("monitoring", "production/monitoring"),
    folder("security", "production/security"),
    folder("release", "production/release"),
    folder("plans", "production/plans"),
    md(
      "PRODUCTION_READINESS.md",
      "production/PRODUCTION_READINESS.md",
      readinessMd,
    ),
    ...s.artifacts.map((a) => fileArtifact(a)),
    json("production-factory.json", "production/production-factory.json", {
      kind: "n0ro.production_factory",
      startupName,
      noBusinessLogicInvented: true,
      respectsEngineeringBrain: true,
      gate: s.gate,
      readiness: s.readiness,
      stats: s.stats,
      release: s.release,
    }),
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-PROD",
    generator: "documentation",
    instructions,
    buildPlanPhaseId: "PH-PROD",
  });
}

function fileArtifact(a: ProductionArtifact): ArtifactInstruction {
  return {
    name: a.path.split("/").pop() ?? a.path,
    type: "file",
    path: a.path,
    generator: "documentation",
    phase: "PH-PROD",
    content: a.content,
  };
}

function folder(name: string, path: string): ArtifactInstruction {
  return {
    name,
    type: "folder",
    path,
    generator: "documentation",
    phase: "PH-PROD",
    folderMode: "merge",
  };
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-PROD",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function json(
  name: string,
  path: string,
  body: Record<string, unknown>,
): ArtifactInstruction {
  return {
    name,
    type: "configuration",
    path,
    generator: "documentation",
    phase: "PH-PROD",
    templateFormat: "json",
    templateBody: JSON.stringify(body, null, 2),
  };
}
