import {
  createArtifactsViaUag,
  type ArtifactInstruction,
} from "@/lib/universal-artifact-generator";
import { mergePackages } from "../package-merger";
import { buildAssemblyDependencyGraph } from "../dependency-graph";
import { buildProjectTree } from "../project-tree";
import { buildAssemblyRoadmap } from "../roadmap";
import { validateAssembly } from "../validators";
import { computeAssemblyReadiness } from "../readiness";
import { checkConsistency } from "../consistency";
import type {
  ProjectAssemblyInputs,
  ProjectSpecification,
} from "../types";

const BANNED = [
  /from\s+["']react["']/i,
  /from\s+["']next(\/|["'])/i,
  /import\s+.*from\s+["']@prisma/i,
  /model\s+\w+\s*\{/,
  /CREATE\s+TABLE/i,
  /SELECT\s+.+\s+FROM/i,
  /app\.(get|post|put|patch|delete)\s*\(/i,
  /export\s+(async\s+)?function\s+\w+/i,
  /useState\s*\(/i,
  /className\s*=\s*["'`{]/,
  /You are a (helpful|senior)/i,
  /system prompt/i,
];

export type AssembleProjectResult = {
  specification: ProjectSpecification;
  artifacts: ReturnType<typeof createArtifactsViaUag>["artifacts"];
  uagErrors: string[];
  uagWarnings: string[];
  consistencyNotes: string[];
};

/**
 * Assemble approved packages into one Project Specification.
 * Never generates code, prompts, or regenerates packages.
 */
export function assembleProjectSpecification(
  input: ProjectAssemblyInputs,
): AssembleProjectResult {
  const modules = mergePackages(input);
  const graph = buildAssemblyDependencyGraph(modules);
  const roadmap = buildAssemblyRoadmap(input.buildPlan);
  const folderStructure = buildProjectTree();

  const validation = validateAssembly({
    inputs: input,
    modules,
    edges: graph.edges,
    cycles: graph.cycles,
    roadmapLength: roadmap.length,
  });

  const readiness = computeAssemblyReadiness({
    inputs: input,
    modules,
    validation,
  });

  const sa = input.engineeringSession.softwareArchitecture;
  const architectureSummary = sa
    ? `Patterns: ${sa.decision.join(", ")}. ${sa.rationale}`
    : "Architecture assembled from approved Backend, Database, API, Frontend, and QA packages.";

  const layers = [
    {
      id: "backend",
      name: "Backend",
      responsibilities: [
        "Domain modules and application services from Backend Package",
        `${input.backendPackage.modules.length} modules`,
      ],
    },
    {
      id: "database",
      name: "Database",
      responsibilities: [
        "Entity ownership and data contexts from Database Package",
        `${input.databasePackage.entities.length} entities`,
      ],
    },
    {
      id: "api",
      name: "API",
      responsibilities: [
        "Resources and contracts from API Package",
        `${input.apiPackage.resources.length} resources`,
      ],
    },
    {
      id: "frontend",
      name: "Frontend",
      responsibilities: [
        "Screens and flows from Frontend Package",
        `${input.frontendPackage.screens.length} screens`,
      ],
    },
    {
      id: "qa",
      name: "QA",
      responsibilities: [
        "Verification surfaces from QA Package",
        `${input.qaPackage.surfaces.length} surfaces`,
      ],
    },
  ];

  const objectives = [
    ...input.requirements.functional.slice(0, 8).map((f) => f.title),
    ...input.buildPlan.phases
      .slice(0, 4)
      .map((p) => `Complete build phase: ${p.name}`),
  ];

  const specification: ProjectSpecification = {
    overview: {
      vision: `${input.startupName} — assembled from approved Requirements, Domain Model, and Engineering architecture.`,
      businessScope: `Functional requirements (${input.requirements.functional.length}) and use cases (${input.useCases.useCases.length}) define business scope.`,
      systemScope: `System scope spans Backend (${input.backendPackage.modules.length}), Database (${input.databasePackage.entities.length}), API (${input.apiPackage.resources.length}), Frontend (${input.frontendPackage.screens.length}), and QA (${input.qaPackage.surfaces.length}) packages.`,
      objectives,
    },
    architecture: {
      summary: architectureSummary,
      layers,
      mermaid: [
        "flowchart TB",
        "  Requirements --> UseCases",
        "  UseCases --> DomainModel",
        "  DomainModel --> Engineering",
        "  Engineering --> BuildPlan",
        "  BuildPlan --> Backend",
        "  Backend --> Database",
        "  Database --> API",
        "  API --> Frontend",
        "  Frontend --> QA",
        "  QA --> ProjectSpecification",
      ].join("\n"),
    },
    modules,
    dependencies: {
      edges: graph.edges,
      cycles: graph.cycles,
      mermaid: graph.mermaid,
    },
    roadmap,
    folderStructure,
    validation,
    readiness,
  };

  const consistencyNotes = checkConsistency({ inputs: input, specification });

  const artifacts = buildSpecificationArtifacts(input, specification);

  assertNoImplementation(
    artifacts.artifacts.map((a) => a.content ?? "").join("\n"),
  );

  return {
    specification,
    artifacts: artifacts.artifacts,
    uagErrors: artifacts.errors,
    uagWarnings: artifacts.warnings,
    consistencyNotes,
  };
}

function buildSpecificationArtifacts(
  input: ProjectAssemblyInputs,
  spec: ProjectSpecification,
) {
  const packageJson = {
    name: `${slug(input.startupName)}-project-specification`,
    kind: "n0ro.project_specification",
    startupName: input.startupName,
    moduleCount: spec.modules.length,
    readiness: spec.readiness.overall,
    validationErrors: spec.validation.filter((v) => v.severity === "error")
      .length,
    packageVersions: {
      requirements: input.requirements.version,
      useCases: input.useCases.version,
      domainModel: input.domainModel.version,
      engineering: input.engineeringSession.version,
      buildPlan: input.buildPlan.version,
      backend: input.backendPackage.version,
      database: input.databasePackage.version,
      api: input.apiPackage.version,
      frontend: input.frontendPackage.version,
      qa: input.qaPackage.version,
    },
  };

  const readme = [
    `# Project Specification — ${input.startupName}`,
    "",
    "Single assembled specification of **what** should be built.",
    "No implementation code. No prompts. No technology choices invented here.",
    "All content is merged from approved architecture packages via the Project Assembly Engine.",
    "Artifacts created exclusively through the Universal Artifact Generator.",
    "",
    `Modules: ${spec.modules.length}`,
    `Readiness: ${spec.readiness.overall}`,
    `Validation issues: ${spec.validation.length}`,
  ].join("\n");

  const overviewMd = [
    "# Overview",
    "",
    "## Vision",
    spec.overview.vision,
    "",
    "## Business Scope",
    spec.overview.businessScope,
    "",
    "## System Scope",
    spec.overview.systemScope,
    "",
    "## Objectives",
    ...spec.overview.objectives.map((o) => `- ${o}`),
  ].join("\n");

  const architectureMd = [
    "# Architecture",
    "",
    spec.architecture.summary,
    "",
    "## Layers",
    ...spec.architecture.layers.flatMap((l) => [
      `### ${l.name}`,
      ...l.responsibilities.map((r) => `- ${r}`),
      "",
    ]),
    "## Pipeline",
    "```mermaid",
    spec.architecture.mermaid,
    "```",
  ].join("\n");

  const modulesMd = [
    "# Modules",
    "",
    ...spec.modules.map(
      (m) =>
        `- **${m.name}** [${m.layer}] (${m.id}) — ${m.purpose}; deps: ${m.dependencies.join(", ") || "none"}`,
    ),
  ].join("\n");

  const dependenciesMd = [
    "# Dependencies",
    "",
    "## Package Pipeline",
    "Backend → Database → API → Frontend → QA",
    "",
    "## Edges",
    ...spec.dependencies.edges.slice(0, 200).map(
      (e) => `- ${e.from} → ${e.to}: ${e.reason}`,
    ),
    "",
    "## Cycles",
    ...(spec.dependencies.cycles.length === 0
      ? ["- None"]
      : spec.dependencies.cycles.map((c) => `- ${c.join(" → ")}`)),
    "",
    "```mermaid",
    spec.dependencies.mermaid,
    "```",
  ].join("\n");

  const roadmapMd = [
    "# Roadmap",
    "",
    "Generated from Build Planner phases only.",
    "",
    ...spec.roadmap.map(
      (r) =>
        `${r.order}. **${r.phaseName}** (${r.phaseId}) — packages: ${r.packages.join(", ") || "none"}`,
    ),
  ].join("\n");

  const folderMd = [
    "# Folder Structure",
    "",
    "Architecture placeholders only — no code files.",
    "",
    ...spec.folderStructure.map((n) => `- \`${n.path}\` — ${n.purpose}`),
  ].join("\n");

  const validationMd = [
    "# Validation",
    "",
    "Issues reported without silent fixes.",
    "",
    ...spec.validation.map(
      (v) => `- [${v.severity}/${v.type}] ${v.message}${v.ref ? ` (${v.ref})` : ""}`,
    ),
    spec.validation.length === 0 ? "- No issues" : "",
  ].join("\n");

  const readinessMd = [
    "# Readiness",
    "",
    `Overall: **${spec.readiness.overall}**`,
    "",
    ...spec.readiness.dimensions.map(
      (d) => `- **${d.label}**: ${d.score} — ${d.explanation}`,
    ),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "project-specification",
      type: "folder",
      path: "project-specification",
      generator: "documentation",
      phase: "PH-DOC",
      folderMode: "merge",
    },
    md("README.md", "project-specification/README.md", readme),
    md("overview.md", "project-specification/overview.md", overviewMd),
    md(
      "architecture.md",
      "project-specification/architecture.md",
      architectureMd,
    ),
    md("modules.md", "project-specification/modules.md", modulesMd),
    md(
      "dependencies.md",
      "project-specification/dependencies.md",
      dependenciesMd,
    ),
    md("roadmap.md", "project-specification/roadmap.md", roadmapMd),
    md(
      "folder-structure.md",
      "project-specification/folder-structure.md",
      folderMd,
    ),
    md("validation.md", "project-specification/validation.md", validationMd),
    md("readiness.md", "project-specification/readiness.md", readinessMd),
    {
      name: "project-specification.json",
      type: "configuration",
      path: "project-specification/project-specification.json",
      generator: "documentation",
      phase: "PH-DOC",
      templateFormat: "json",
      templateBody: JSON.stringify(
        { ...packageJson, specification: spec },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-DOC",
    generator: "documentation",
    instructions,
    engineeringDecisionIds: [
      input.engineeringSession.softwareArchitecture?.id,
    ].filter((x): x is string => Boolean(x)),
    buildPlanPhaseId: input.buildPlan.phases[0]?.id,
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-DOC",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Project Assembly produced banned implementation pattern: ${re.source}`,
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
