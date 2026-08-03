import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleAiFactory } from "./assemble";
import type {
  AiFactoryInputs,
  AiFactoryPayload,
  AiFactorySnapshot,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
  /from\s+["']next(\/|["'])/i,
];

export function generateAiFactory(input: AiFactoryInputs): {
  package: Omit<
    AiFactoryPayload,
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
} {
  const snapshot = assembleAiFactory(input);
  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    snapshot,
  });
  assertNoImpl(viaUag.artifacts.map((a) => a.content ?? "").join("\n"));

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      projectSpecificationId: input.projectSpecification.id,
      projectSpecificationVersion: input.projectSpecification.version,
      cursorPackageId: input.cursorPackage.id,
      cursorPackageVersion: input.cursorPackage.version,
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportAiFactoryArtifacts(
  payload: AiFactoryPayload,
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
      phase: "PH-AI-FACTORY",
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
      dependencies: payload.snapshot.liveSprints.slice(0, 40).map((s) => ({
        from: s.sprintId,
        to: s.nextSprintId ?? "end",
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: AiFactorySnapshot;
}) {
  const { startupName, snapshot: s } = input;

  const readme = [
    `# AI Factory Runtime — ${startupName}`,
    "",
    "Executable autonomous development workspace.",
    "No architecture changes. No code generation outside approved workspace.",
    "",
    `Executable: ${s.gate.executable}`,
    `Current sprint: ${s.workspaceState.currentSprintId ?? "n/a"}`,
    `Auto progression: ${s.gate.autoProgression}`,
    `Live validation checks: ${s.liveValidation.length}`,
  ].join("\n");

  const runtimeMd = [
    "# Workspace Runtime",
    "",
    `- current worker: ${s.runtime.currentWorker ?? "n/a"}`,
    `- completed tasks: ${s.runtime.completedTasks.length}`,
    `- blocked tasks: ${s.runtime.blockedTasks.length}`,
    `- checkpoints: ${s.runtime.checkpoints.length}`,
    `- active files: ${s.runtime.activeFiles.length}`,
    "",
    "## Active files",
    ...s.runtime.activeFiles.map((f) => `- ${f}`),
  ].join("\n");

  const stateMd = [
    "# AI Workspace State",
    "",
    `- Current Sprint: ${s.workspaceState.currentSprintId} (${s.workspaceState.currentSprintName})`,
    `- Current File: ${s.workspaceState.currentFile}`,
    `- Current Task: ${s.workspaceState.currentTaskId} — ${s.workspaceState.currentTaskTitle}`,
    `- Worker: ${s.workspaceState.workerId}`,
    `- Review Status: ${s.workspaceState.reviewStatus}`,
    `- Checkpoint: ${s.workspaceState.checkpointId}`,
    `- Validation: ${s.workspaceState.validationSummary}`,
    `- Estimated Completion: ${s.workspaceState.estimatedCompletionPercent}%`,
  ].join("\n");

  const sprintsMd = [
    "# Live Sprint Controller",
    "",
    "When a sprint reaches Done, the next sprint auto-starts. No manual start.",
    "",
    ...s.liveSprints.map(
      (sp) =>
        `## ${sp.sprintId} — ${sp.sprintName}\n\n` +
        `Status: **${sp.status}** · ${sp.progressPercent}% · autoStarted=${sp.autoStarted}\n\n` +
        `${progressBar(sp.progressPercent)}\n\n` +
        `Objective: ${sp.objective}\n`,
    ),
  ].join("\n");

  const workersMd = [
    "# Multi-Agent Workspace",
    "",
    "Cursor → Claude → QA → GitHub",
    "",
    ...s.workers.map(
      (w) =>
        `- **${w.name}** [${w.status}] util=${w.utilizationPercent}% file=${w.currentFile ?? "—"}`,
    ),
    "",
    "## Pipeline",
    ...s.pipeline.map(
      (p) => `- ${p.workerId} @ ${p.sprintId}: ${p.status} — ${p.detail}`,
    ),
  ].join("\n");

  const validationMd = [
    "# Live Validation",
    "",
    "Every planned file immediately receives lint · build · test · architecture checks.",
    "",
    ...s.liveValidation.slice(0, 80).map(
      (v) => `- [${v.result}] ${v.kind} · ${v.filePath} — ${v.detail}`,
    ),
  ].join("\n");

  const recoveryMd = [
    "# Workspace Recovery",
    "",
    "If Cursor crashes — resume exact file, sprint, checkpoint.",
    "",
    `- lastSprintId: ${s.recovery.lastSprintId}`,
    `- lastTaskId: ${s.recovery.lastTaskId}`,
    `- lastFile: ${s.recovery.lastFile}`,
    `- lastCheckpointId: ${s.recovery.lastCheckpointId}`,
    `- lastWorkerId: ${s.recovery.lastWorkerId}`,
    "",
    "## Instructions",
    ...s.recovery.resumeInstructions.map((r) => `- ${r}`),
  ].join("\n");

  const diffMd = [
    "# Workspace Diff",
    "",
    `${s.diff.labelYesterday} → ${s.diff.labelToday}`,
    "",
    `Risk: **${s.diff.risk}** · coverage Δ ${s.diff.coverageDeltaPercent}%`,
    "",
    "## Files added",
    ...(s.diff.filesAdded.length
      ? s.diff.filesAdded.map((f) => `- ${f}`)
      : ["- (none)"]),
    "",
    "## Files changed",
    ...(s.diff.filesChanged.length
      ? s.diff.filesChanged.map((f) => `- ${f}`)
      : ["- (none)"]),
    "",
    "## Tests added",
    ...(s.diff.testsAdded.length
      ? s.diff.testsAdded.map((f) => `- ${f}`)
      : ["- (none)"]),
    "",
    ...s.diff.notes.map((n) => `- ${n}`),
  ].join("\n");

  const coachingMd = [
    "# AI Coaching",
    "",
    "Knowledge Graph actively helps the live workspace.",
    "",
    ...s.coaching.map(
      (c) =>
        `## ${c.severity.toUpperCase()} — ${c.title}\n\n${c.detail}\n\n→ ${c.action} _(source: ${c.source})_`,
    ),
  ].join("\n\n");

  const analyticsMd = [
    "# Productivity Analytics",
    "",
    `- AI velocity: ${s.analytics.aiVelocityTasksPerSprint} tasks/sprint`,
    `- Sprint velocity: ${s.analytics.sprintVelocityPercent}%`,
    `- Average fixes: ${s.analytics.averageFixes}`,
    `- Retries: ${s.analytics.retries}`,
    `- Quality: ${s.analytics.qualityScore}`,
    `- AI utilization: ${s.analytics.aiUtilizationPercent}%`,
    "",
    "## Worker efficiency",
    ...s.analytics.workerEfficiency.map(
      (w) =>
        `- ${w.workerId}: ${w.efficiencyPercent}% (${w.tasksHandled} tasks)`,
    ),
  ].join("\n");

  const timelineMd = [
    "# Runtime Timeline",
    "",
    ...s.timeline.map((t) => `- [${t.kind}] ${t.detail}`),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    folder("ai-factory", "ai-factory"),
    md("README.md", "ai-factory/README.md", readme),
    md("runtime.md", "ai-factory/runtime.md", runtimeMd),
    md("workspace-state.md", "ai-factory/workspace-state.md", stateMd),
    md("live-sprints.md", "ai-factory/live-sprints.md", sprintsMd),
    md("workers.md", "ai-factory/workers.md", workersMd),
    md("validation.md", "ai-factory/validation.md", validationMd),
    md("recovery.md", "ai-factory/recovery.md", recoveryMd),
    md("diff.md", "ai-factory/diff.md", diffMd),
    md("coaching.md", "ai-factory/coaching.md", coachingMd),
    md("analytics.md", "ai-factory/analytics.md", analyticsMd),
    md("timeline.md", "ai-factory/timeline.md", timelineMd),
    json("snapshot.json", "ai-factory/snapshot.json", {
      gate: s.gate,
      workspaceState: s.workspaceState,
      analytics: s.analytics,
      recovery: s.recovery,
    }),
    json("ai-factory.json", "ai-factory/ai-factory.json", {
      kind: "n0ro.ai_factory_runtime",
      startupName,
      executable: s.gate.executable,
      continuous: s.continuous,
      noArchitectureChanges: s.noArchitectureChanges,
      workspaceOnly: s.workspaceOnly,
    }),
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-AI-FACTORY",
    generator: "documentation",
    instructions,
    buildPlanPhaseId: "PH-AI-FACTORY",
  });
}

function progressBar(pct: number): string {
  const filled = Math.round(pct / 10);
  return "`" + "█".repeat(filled) + "░".repeat(10 - filled) + "` " + pct + "%";
}

function folder(name: string, path: string): ArtifactInstruction {
  return {
    name,
    type: "folder",
    path,
    generator: "documentation",
    phase: "PH-AI-FACTORY",
    folderMode: "merge",
  };
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-AI-FACTORY",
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
    phase: "PH-AI-FACTORY",
    templateFormat: "json",
    templateBody: JSON.stringify(body, null, 2),
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `AI Factory produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
