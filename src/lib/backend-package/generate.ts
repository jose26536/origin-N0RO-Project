import {
  createArtifactsViaUag,
  type ArtifactInstruction,
  type ExportFormat,
  exportArtifacts,
} from "@/lib/universal-artifact-generator";
import { discoverBackendModules } from "./discover";
import { buildBackendArchitecture } from "./architecture";
import { computeReadiness } from "./readiness";
import { validateBackendPackage } from "./validation";
import { buildBackendRoadmap } from "./roadmap";
import type {
  BackendPackageInputs,
  BackendPackagePayload,
} from "./types";

const BANNED = [
  /CREATE\s+TABLE/i,
  /prisma\./i,
  /model\s+\w+\s*\{/,
  /class\s+\w+Controller/i,
  /class\s+\w+Service/i,
  /class\s+\w+Repository/i,
  /interface\s+\w+Dto/i,
  /export\s+async\s+function\s+handle/i,
];

export type GenerateBackendPackageResult = {
  package: Omit<
    BackendPackagePayload,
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
  > & { exports?: BackendPackagePayload["exports"] };
  uagErrors: string[];
  uagWarnings: string[];
};

/**
 * Build the Backend Architecture Package.
 * Every file artifact is created exclusively via createArtifactsViaUag().
 */
export function generateBackendPackage(
  input: BackendPackageInputs,
): GenerateBackendPackageResult {
  const { modules, edges, cycles } = discoverBackendModules({
    domainModel: input.domainModel,
    useCases: input.useCases,
  });

  const architecture = buildBackendArchitecture({
    startupName: input.startupName,
    modules,
    edges,
    engineeringSession: input.engineeringSession,
  });

  const validation = validateBackendPackage({
    modules,
    edges,
    cycles,
    prerequisitesOk: true,
    missingPrerequisites: [],
  });

  const readiness = computeReadiness({
    modules,
    edges,
    cycles,
    architecture,
    validationErrorCount: validation.filter((v) => v.severity === "error")
      .length,
  });

  const roadmap = buildBackendRoadmap({
    modules,
    buildPlan: input.buildPlan,
  });

  const moduleManifest = {
    version: 1,
    generator: "backend",
    modules: modules.map((m) => ({
      id: m.id,
      name: m.name,
      kind: m.kind,
      boundedContextId: m.boundedContextId,
      ownedEntities: m.ownedEntities,
      dependencies: m.dependencies,
      complexity: m.complexity,
      priority: m.priority,
      implementationOrder: m.implementationOrder,
    })),
  };

  const backendPackageJson = {
    name: `${slug(input.startupName)}-backend-package`,
    kind: "n0ro.backend_architecture_package",
    startupName: input.startupName,
    moduleCount: modules.length,
    readiness: readiness.overall,
    domainModelVersion: input.domainModel.version,
    buildPlanVersion: input.buildPlan.version,
    uagSessionVersion: input.uagSessionVersion,
  };

  const folderTree = [
    "backend-package/",
    "├── README.md",
    "├── architecture.md",
    "├── folder-tree.md",
    "├── dependency-graph.md",
    "├── implementation-roadmap.md",
    "├── module-manifest.json",
    "└── backend-package.json",
  ].join("\n");

  const dependencyGraphMd = [
    "# Backend Module Dependency Graph",
    "",
    "```mermaid",
    architecture.dependencyGraphMermaid,
    "```",
    "",
    "## Edges",
    ...edges.map(
      (e) => `- ${e.fromModuleId} → ${e.toModuleId}: ${e.reason}`,
    ),
    "",
    "## Cycles",
    cycles.length
      ? cycles.map((c) => `- ${c.join(" → ")}`).join("\n")
      : "- None detected",
  ].join("\n");

  const roadmapMd = [
    "# Backend Implementation Roadmap",
    "",
    "Architecture sequencing only — no implementation artifacts.",
    "",
    ...roadmap.map(
      (r) =>
        `${r.order}. **${r.moduleName}** (${r.phaseName ?? "unscoped"}) — ${r.storyHint} [risk=${r.risk}]`,
    ),
  ].join("\n");

  const architectureMd = [
    architecture.overview,
    "",
    "## Layer Diagram",
    "",
    "```mermaid",
    architecture.layerDiagramMermaid,
    "```",
    "",
    "## Communication Flow",
    "",
    "```mermaid",
    architecture.communicationFlowMermaid,
    "```",
    "",
    "## Layers",
    ...architecture.layers.map(
      (l) =>
        `- **${l.layer}**: ${l.present ? "present" : "absent"} — ${l.notes}`,
    ),
  ].join("\n");

  const readme = [
    `# Backend Package — ${input.startupName}`,
    "",
    "Production-ready **backend architecture package**.",
    "",
    "This package does **not** include application code, SQL, Prisma, controllers, services, repositories, or DTOs.",
    "All files are generated through the Universal Artifact Generator.",
    "",
    `Modules: ${modules.length}`,
    `Readiness: ${readiness.overall}`,
    `Validation issues: ${validation.length}`,
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "backend-package",
      type: "folder",
      path: "backend-package",
      generator: "backend",
      phase: "PH-002",
      folderMode: "merge",
    },
    {
      name: "README.md",
      type: "documentation",
      path: "backend-package/README.md",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "markdown",
      templateBody: readme,
    },
    {
      name: "architecture.md",
      type: "documentation",
      path: "backend-package/architecture.md",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "markdown",
      templateBody: architectureMd,
    },
    {
      name: "folder-tree.md",
      type: "documentation",
      path: "backend-package/folder-tree.md",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "markdown",
      templateBody: `# Backend Package Folder Tree\n\n\`\`\`\n${folderTree}\n\`\`\`\n`,
    },
    {
      name: "dependency-graph.md",
      type: "diagram",
      path: "backend-package/dependency-graph.md",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "markdown",
      templateBody: dependencyGraphMd,
    },
    {
      name: "implementation-roadmap.md",
      type: "documentation",
      path: "backend-package/implementation-roadmap.md",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "markdown",
      templateBody: roadmapMd,
    },
    {
      name: "module-manifest.json",
      type: "manifest",
      path: "backend-package/module-manifest.json",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "json",
      templateBody: JSON.stringify(moduleManifest, null, 2),
    },
    {
      name: "backend-package.json",
      type: "configuration",
      path: "backend-package/backend-package.json",
      generator: "backend",
      phase: "PH-002",
      templateFormat: "json",
      templateBody: JSON.stringify(backendPackageJson, null, 2),
    },
  ];

  const viaUag = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-002",
    generator: "backend",
    instructions,
    sourceRequirementIds: modules.flatMap((m) => m.requirements).slice(0, 80),
    sourceUseCaseIds: modules.flatMap((m) => m.useCases).slice(0, 80),
    sourceDomainEntityIds: modules.flatMap((m) => m.ownedEntities).slice(0, 80),
    engineeringDecisionIds: [
      input.engineeringSession.softwareArchitecture?.id,
      input.engineeringSession.backendArchitecture?.id,
    ].filter((x): x is string => Boolean(x)),
    buildPlanPhaseId: "PH-002",
  });

  assertNoImplementation(viaUag.artifacts.map((a) => a.content ?? "").join("\n"));

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      domainModelId: input.domainModel.id,
      domainModelVersion: input.domainModel.version,
      modules,
      edges,
      cycles,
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
          moduleId: null,
        })),
      ],
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportBackendPackageArtifacts(
  payload: BackendPackagePayload,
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
      phase: "PH-002",
      generator: "backend",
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
      dependencies: payload.edges.map((e) => ({
        from: e.fromModuleId,
        to: e.toModuleId,
      })),
    },
  });
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Backend Package Generator produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "project";
}
