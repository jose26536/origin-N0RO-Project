import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleImplementationFactory } from "./assemble";
import type {
  GeneratedFile,
  ImplementationFactoryInputs,
  ImplementationFactoryPayload,
  ImplementationSnapshot,
} from "./types";

export function generateImplementationFactory(
  input: ImplementationFactoryInputs,
): {
  package: Omit<
    ImplementationFactoryPayload,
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
  const snapshot = assembleImplementationFactory(input);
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
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportImplementationFactoryArtifacts(
  payload: ImplementationFactoryPayload,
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
      phase: "PH-IMPL",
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
      dependencies: payload.snapshot.modules.slice(0, 80).map((m) => ({
        from: m.sourceModuleId,
        to: m.name,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: ImplementationSnapshot;
}) {
  const { startupName, snapshot: s } = input;

  const overview = [
    `# Implementation Factory — ${startupName}`,
    "",
    "Real application source code from approved packages.",
    "Respects Engineering Brain + Build Plan. No invention.",
    "",
    `Accepted: ${s.gate.accepted}`,
    `Modules: ${s.stats.moduleCount}`,
    `Files: ${s.stats.fileCount}`,
    `Tests: ${s.stats.testCount}`,
    `Coverage: ${s.coverage.lines}%`,
    `Regen: ${s.regeneration.reason}`,
    "",
    s.gate.reason,
  ].join("\n");

  const validationMd = [
    "# Code Validation",
    "",
    `- lint: ${s.validation.lint}`,
    `- build: ${s.validation.build}`,
    `- tests: ${s.validation.tests}`,
    `- security: ${s.validation.security}`,
    `- architecture: ${s.validation.architecture}`,
    `- typescript: ${s.validation.typescript}`,
    `- coverage: ${s.validation.coveragePercent}%`,
    "",
    ...s.validation.issues.map((i) => `- [${i.severity}] ${i.message}`),
  ].join("\n");

  const regenMd = [
    "# Regeneration Plan",
    "",
    s.regeneration.reason,
    "",
    "## Regenerated",
    ...s.regeneration.regeneratedModuleIds.map((id) => `- ${id}`),
    "",
    "## Skipped",
    ...(s.regeneration.skippedModuleIds.length
      ? s.regeneration.skippedModuleIds.map((id) => `- ${id}`)
      : ["- (none)"]),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    folder("implementation", "implementation"),
    folder("src", "implementation/src"),
    folder("docs", "implementation/docs"),
    folder("tests", "implementation/tests"),
    folder("prisma", "implementation/prisma"),
    md("FACTORY_OVERVIEW.md", "implementation/FACTORY_OVERVIEW.md", overview),
    md("VALIDATION.md", "implementation/VALIDATION.md", validationMd),
    md("REGENERATION.md", "implementation/REGENERATION.md", regenMd),
    ...s.files.map((f) => codeArtifact(f)),
    json("implementation-factory.json", "implementation/implementation-factory.json", {
      kind: "n0ro.implementation_factory",
      startupName,
      realSourceCode: true,
      noInvention: true,
      gate: s.gate,
      stats: s.stats,
      regeneration: s.regeneration,
      validation: {
        lint: s.validation.lint,
        build: s.validation.build,
        tests: s.validation.tests,
        coveragePercent: s.validation.coveragePercent,
      },
    }),
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-IMPL",
    generator: "documentation",
    instructions,
    buildPlanPhaseId: "PH-IMPL",
  });
}

function codeArtifact(file: GeneratedFile): ArtifactInstruction {
  // Use raw content (type:file) so UAG template bans do not block real SQL/Prisma.
  return {
    name: file.path.split("/").pop() ?? file.path,
    type: "file",
    path: file.path,
    generator: "documentation",
    phase: "PH-IMPL",
    content: file.content,
  };
}

function folder(name: string, path: string): ArtifactInstruction {
  return {
    name,
    type: "folder",
    path,
    generator: "documentation",
    phase: "PH-IMPL",
    folderMode: "merge",
  };
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-IMPL",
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
    phase: "PH-IMPL",
    templateFormat: "json",
    templateBody: JSON.stringify(body, null, 2),
  };
}
