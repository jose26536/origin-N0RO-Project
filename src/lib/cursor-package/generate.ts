import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { generateSprints } from "./sprint-generator";
import {
  buildSprintDependencyGraph,
  detectSprintCycles,
} from "./dependency-engine";
import { buildCodingStandards } from "./coding-standards";
import { buildProgressMarkers } from "./progress";
import { buildInitialRecovery, formatRecoveryMarkdown } from "./recovery";
import { buildVerificationDocs } from "./verification";
import { buildCursorMemory } from "./memory";
import {
  attachContextFromInputs,
  buildTaskGraphMermaid,
  formatSprintMarkdown,
} from "./context";
import { buildAiMemoryPack, formatAiMemoryMarkdown } from "./ai-memory";
import {
  buildCursorRules,
  formatArchitectureRules,
  formatProjectRules,
  formatTestingRules,
  formatValidationRules,
} from "./rules";
import {
  buildWorkspaceManifests,
  planIncrementalWorkspace,
} from "./manifests";
import type {
  CursorPackageInputs,
  CursorPackagePayload,
  CursorSprint,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /from\s+["']next(\/|["'])/i,
  /import\s+.*from\s+["']@prisma/i,
  /model\s+\w+\s*\{/,
  /CREATE\s+TABLE/i,
  /SELECT\s+.+\s+FROM/i,
  /export\s+default\s+function\s+\w+/i,
  /useState\s*\(/i,
  /className\s*=\s*["'`{]/,
  /app\.(get|post|put|patch|delete)\s*\(/i,
];

export type GenerateCursorPackageResult = {
  package: Omit<
    CursorPackagePayload,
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

export function generateCursorPackage(
  input: CursorPackageInputs,
): GenerateCursorPackageResult {
  const spec = input.projectSpecification.specification;
  const startupName = input.startupName;

  const { milestones, epics, sprints: rawSprints } = generateSprints({
    startupName,
    specification: spec,
  });

  let sprints = attachContextFromInputs(input, rawSprints);
  const dependencies = buildSprintDependencyGraph(sprints);
  sprints = sprints.map((s) => ({
    ...s,
    produces: s.produces.length
      ? s.produces
      : s.moduleIds.map((id) => `module:${id}`),
  }));

  const cycles = detectSprintCycles(sprints, dependencies);
  const codingStandards = buildCodingStandards(spec);
  const progress = buildProgressMarkers(sprints);
  const recovery = buildInitialRecovery(sprints);
  const verification = buildVerificationDocs({ specification: spec, sprints });
  const memoryFiles = buildCursorMemory({
    startupName,
    specification: spec,
    sprints,
  });
  const aiMemory = buildAiMemoryPack(input);
  const cursorRules = buildCursorRules({ inputs: input, sprints });
  const incremental = planIncrementalWorkspace({
    sprints,
    previous: input.previous ?? null,
    changedModuleIds: input.changedModuleIds,
  });
  const taskGraphMermaid = buildTaskGraphMermaid(sprints);
  const manifests = buildWorkspaceManifests({
    inputs: input,
    sprints,
    dependencies,
    aiMemory,
    cursorRules,
    incremental,
    taskGraphMermaid,
  });

  const validation = [
    ...cycles.map((c) => ({
      id: crypto.randomUUID(),
      severity: "error" as const,
      type: "circular_sprint_dependency",
      message: `Circular sprint dependency: ${c.join(" → ")}`,
    })),
    ...(sprints.length === 0
      ? [
          {
            id: crypto.randomUUID(),
            severity: "error" as const,
            type: "no_sprints",
            message: "No sprints generated from Project Specification",
          },
        ]
      : []),
    ...spec.modules
      .filter((m) => !sprints.some((s) => s.moduleIds.includes(m.id)))
      .map((m) => ({
        id: crypto.randomUUID(),
        severity: "warning" as const,
        type: "uncovered_module",
        message: `Module ${m.name} (${m.id}) not assigned to a sprint`,
      })),
  ];

  const readiness = {
    overall: Math.max(
      0,
      Math.min(
        100,
        50 +
          Math.min(30, sprints.length * 2) +
          Math.min(20, milestones.length * 3) -
          validation.filter((v) => v.severity === "error").length * 15,
      ),
    ),
    explanation:
      "Based on sprint/milestone coverage from Project Specification and validation errors",
  };

  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName,
    spec,
    sprints,
    codingStandards,
    progress,
    recovery,
    verification,
    memoryFiles,
    dependencies,
    aiMemory,
    cursorRules,
    incremental,
    manifests,
    taskGraphMermaid,
    packageMeta: {
      projectSpecificationVersion: input.projectSpecification.version,
      readiness: readiness.overall,
      sprintCount: sprints.length,
      incremental,
    },
  });

  assertNoImplementation(
    viaUag.artifacts.map((a) => a.content ?? "").join("\n"),
  );

  return {
    package: {
      projectId: input.projectId,
      startupName,
      projectSpecificationId: input.projectSpecification.id,
      projectSpecificationVersion: input.projectSpecification.version,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      milestones,
      epics,
      sprints,
      dependencies,
      codingStandards,
      progress,
      recovery,
      memoryFiles,
      aiMemory,
      cursorRules,
      incremental,
      manifests,
      taskGraphMermaid,
      verification,
      validation: [
        ...validation,
        ...viaUag.errors.map((message) => ({
          id: crypto.randomUUID(),
          severity: "error" as const,
          type: "uag",
          message: `UAG: ${message}`,
        })),
      ],
      readiness,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportCursorPackageArtifacts(
  payload: CursorPackagePayload,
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
      phase: "PH-CURSOR",
      generator: "cursor",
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
      dependencies: payload.dependencies.map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  spec: CursorPackageInputs["projectSpecification"]["specification"];
  sprints: CursorSprint[];
  codingStandards: CursorPackagePayload["codingStandards"];
  progress: CursorPackagePayload["progress"];
  recovery: CursorPackagePayload["recovery"];
  verification: CursorPackagePayload["verification"];
  memoryFiles: CursorPackagePayload["memoryFiles"];
  dependencies: CursorPackagePayload["dependencies"];
  aiMemory: CursorPackagePayload["aiMemory"];
  cursorRules: CursorPackagePayload["cursorRules"];
  incremental: CursorPackagePayload["incremental"];
  manifests: CursorPackagePayload["manifests"];
  taskGraphMermaid: string;
  packageMeta: Record<string, unknown>;
}) {
  const {
    startupName,
    spec,
    sprints,
    codingStandards,
    progress,
    recovery,
    verification,
    memoryFiles,
    dependencies,
    aiMemory,
    cursorRules,
    incremental,
    manifests,
    taskGraphMermaid,
  } = input;

  const readme = [
    `# Cursor Package — ${startupName}`,
    "",
    "Complete AI development workspace for Cursor.",
    "Generated from Approved Project Specification only.",
    "",
    "- One workspace · One master prompt · Incremental sprints",
    "- No architecture decisions · No implementation in this package",
    "",
    `Sprints: ${sprints.length}`,
    `Incremental: ${incremental.reason}`,
  ].join("\n");

  const masterPrompt = [
    `# MASTER PROMPT — ${startupName}`,
    "",
    "This is NOT a coding prompt. It is the operating charter for incremental delivery.",
    "",
    "## Project",
    spec.overview.vision,
    "",
    "## Architecture",
    spec.architecture.summary,
    "",
    "## Rules",
    "- Work one sprint at a time: Build → Review → Next",
    "- Read AI_MEMORY.md and CURSOR_CONTEXT.md before every sprint",
    "- Follow PROJECT_RULES.md and ARCHITECTURE_RULES.md",
    "- NEVER invent modules not listed in the Project Specification",
    "- NEVER redesign architecture or change technology decisions",
    "",
    "## Forbidden Actions",
    "- Generate the entire app in one shot",
    "- Skip sprint verification pack",
    "- Modify protected N0RO engines",
    "",
    "## Acceptance Process",
    "1. Complete sprint tasks",
    "2. Run npm install, lint, build, test",
    "3. Complete Definition of Done",
    "4. Update recovery + checkpoints",
    "5. Only then open the next sprint",
  ].join("\n");

  const cursorContext = [
    `# CURSOR_CONTEXT — ${startupName}`,
    "",
    "Exactly enough context so Cursor never loses place.",
    "",
    "## Business",
    spec.overview.businessScope,
    "",
    "## Objectives",
    ...spec.overview.objectives.map((o) => `- ${o}`),
    "",
    "## System scope",
    spec.overview.systemScope,
    "",
    "## Architecture",
    spec.architecture.summary,
    "",
    "## Modules",
    ...spec.modules.map(
      (m) => `- [${m.layer}] ${m.name} (${m.id}) — ${m.purpose}`,
    ),
    "",
    "## Task graph",
    "```mermaid",
    taskGraphMermaid,
    "```",
  ].join("\n");

  const dependenciesMd = [
    "# DEPENDENCIES",
    "",
    "Sprint DAG — Cursor always knows what unlocks next.",
    "",
    "```mermaid",
    taskGraphMermaid,
    "```",
    "",
    ...dependencies.map((e) => `- ${e.from} → ${e.to} (${e.reason})`),
  ].join("\n");

  const standardsMd = [
    "# CODING_STANDARDS",
    "",
    "## Naming",
    ...codingStandards.naming.map((x) => `- ${x}`),
    "",
    "## Folder Structure",
    ...codingStandards.folderStructure.map((x) => `- ${x}`),
    "",
    "## Architecture",
    ...codingStandards.architecture.map((x) => `- ${x}`),
    "",
    "## Patterns",
    ...codingStandards.patterns.map((x) => `- ${x}`),
    "",
    "## Testing",
    ...codingStandards.testing.map((x) => `- ${x}`),
    "",
    "## Security",
    ...codingStandards.security.map((x) => `- ${x}`),
    "",
    "## Performance",
    ...codingStandards.performance.map((x) => `- ${x}`),
    "",
    "## Documentation",
    ...codingStandards.documentation.map((x) => `- ${x}`),
    "",
    "## Git Conventions",
    ...codingStandards.gitConventions.map((x) => `- ${x}`),
  ].join("\n");

  const progressMd = [
    "# Progress Tracker",
    "",
    ...progress.map(
      (p) =>
        `- **${p.percent}%** ${p.label} — current: ${p.currentSprintId ?? "done"}; remaining: ${p.remainingSprintIds.length}`,
    ),
  ].join("\n");

  const regen = new Set(incremental.regeneratedSprintIds);
  const sprintArtifacts = sprints.flatMap((s) => {
    const body =
      incremental.fullRebuild || regen.has(s.id) || regen.size === 0
        ? formatSprintMarkdown(s)
        : [
            `# ${s.id} — ${s.name}`,
            "",
            "Incremental workspace: prior sprint content retained; global context/deps/validation refreshed.",
            "",
            formatSprintMarkdown(s),
          ].join("\n");
    return [
      md(`${s.id}.md`, `cursor-package/${s.id}.md`, body),
      md(`${s.id}.md`, `cursor-package/SPRINTS/${s.id}.md`, body),
    ];
  });

  const instructions: ArtifactInstruction[] = [
    folder("cursor-package", "cursor-package"),
    folder("SPRINTS", "cursor-package/SPRINTS"),
    folder("CHECKLISTS", "cursor-package/CHECKLISTS"),
    folder("VERIFICATION", "cursor-package/VERIFICATION"),
    folder(".cursor", "cursor-package/.cursor"),
    md("README.md", "cursor-package/README.md", readme),
    md("MASTER_PROMPT.md", "cursor-package/MASTER_PROMPT.md", masterPrompt),
    md("CURSOR_CONTEXT.md", "cursor-package/CURSOR_CONTEXT.md", cursorContext),
    md("AI_MEMORY.md", "cursor-package/AI_MEMORY.md", formatAiMemoryMarkdown(aiMemory)),
    md(
      "PROJECT_RULES.md",
      "cursor-package/PROJECT_RULES.md",
      formatProjectRules(cursorRules),
    ),
    md(
      "ARCHITECTURE_RULES.md",
      "cursor-package/ARCHITECTURE_RULES.md",
      formatArchitectureRules(spec.architecture.summary, spec.architecture.layers),
    ),
    md("CODING_STANDARDS.md", "cursor-package/CODING_STANDARDS.md", standardsMd),
    md("TESTING_RULES.md", "cursor-package/TESTING_RULES.md", formatTestingRules()),
    md(
      "VALIDATION_RULES.md",
      "cursor-package/VALIDATION_RULES.md",
      formatValidationRules(),
    ),
    md("DEPENDENCIES.md", "cursor-package/DEPENDENCIES.md", dependenciesMd),
    md("PROGRESS.md", "cursor-package/PROGRESS.md", progressMd),
    md("RECOVERY.md", "cursor-package/RECOVERY.md", formatRecoveryMarkdown(recovery)),
    md(
      "CHECKLISTS/README.md",
      "cursor-package/CHECKLISTS/README.md",
      "# CHECKLISTS\n\nPer-sprint checklists live inside each SPRINT_NNN.md.",
    ),
    md(
      "verification-checklist.md",
      "cursor-package/VERIFICATION/verification-checklist.md",
      [
        "# Verification Checklist",
        "",
        ...verification.verificationChecklist.map((x) => `- [ ] ${x}`),
      ].join("\n"),
    ),
    md(
      "definition-of-done.md",
      "cursor-package/VERIFICATION/definition-of-done.md",
      [
        "# Definition of Done",
        "",
        ...verification.definitionOfDone.map((x) => `- [ ] ${x}`),
      ].join("\n"),
    ),
    md(
      "deployment-checklist.md",
      "cursor-package/VERIFICATION/deployment-checklist.md",
      [
        "# Deployment Checklist",
        "",
        ...verification.deploymentChecklist.map((x) => `- [ ] ${x}`),
      ].join("\n"),
    ),
    md(
      "rollback-checklist.md",
      "cursor-package/VERIFICATION/rollback-checklist.md",
      [
        "# Rollback Checklist",
        "",
        ...verification.rollbackChecklist.map((x) => `- [ ] ${x}`),
      ].join("\n"),
    ),
    ...sprintArtifacts,
    ...memoryFiles.map((f) =>
      md(f.path.split("/").pop() ?? "memory.md", f.path, f.body),
    ),
    json("TASK_INDEX.json", "cursor-package/TASK_INDEX.json", manifests.taskIndex),
    json("CHECKPOINTS.json", "cursor-package/CHECKPOINTS.json", manifests.checkpoints),
    json("workspace.json", "cursor-package/workspace.json", manifests.workspace),
    json("modules.json", "cursor-package/modules.json", manifests.modules),
    json(
      "dependencies.json",
      "cursor-package/dependencies.json",
      manifests.dependencies,
    ),
    json("tasks.json", "cursor-package/tasks.json", manifests.tasks),
    json("validation.json", "cursor-package/validation.json", manifests.validation),
    json("memory.json", "cursor-package/memory.json", manifests.memory),
    json("cursor-package.json", "cursor-package/cursor-package.json", {
      name: `${slug(startupName)}-cursor-package`,
      kind: "n0ro.cursor_development_workspace",
      startupName,
      ...input.packageMeta,
    }),
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-CURSOR",
    generator: "cursor",
    instructions,
    buildPlanPhaseId: "PH-CURSOR",
  });
}

function folder(name: string, path: string): ArtifactInstruction {
  return {
    name,
    type: "folder",
    path,
    generator: "cursor",
    phase: "PH-CURSOR",
    folderMode: "merge",
  };
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "cursor",
    phase: "PH-CURSOR",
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
    generator: "cursor",
    phase: "PH-CURSOR",
    templateFormat: "json",
    templateBody: JSON.stringify(body, null, 2),
  };
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Cursor Package Generator produced banned implementation pattern: ${re.source}`,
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
