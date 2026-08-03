import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleControlCenterSnapshot } from "./assemble";
import type {
  ControlCenterInputs,
  ControlCenterPayload,
  ControlCenterSnapshot,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateControlCenter(input: ControlCenterInputs): {
  package: Omit<
    ControlCenterPayload,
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
  const snapshot = assembleControlCenterSnapshot(input);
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
      sourceVersions: {
        cursor: input.cursorPackage?.version ?? null,
        claude: input.claudePackage?.version ?? null,
        github: input.githubPackage?.version ?? null,
        orchestrator: input.orchestrator?.version ?? null,
      },
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportControlCenterArtifacts(
  payload: ControlCenterPayload,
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
      phase: "PH-CONTROL",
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
      dependencies: [],
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: ControlCenterSnapshot;
}) {
  const { startupName, snapshot } = input;

  const overview = [
    `# AI Development Control Center — ${startupName}`,
    "",
    "Execution OS for AI workers. Tracks sprints, workers, risks, and recovery.",
    "Does not generate application code.",
    "",
    `Overall readiness: **${snapshot.readiness.overall}%**`,
    `MVP: ${snapshot.mvp.answer}`,
    "",
    "## Gates",
    `- Claude review: ${snapshot.gates.canClaudeReview} — ${snapshot.gates.reasons.claude}`,
    `- Cursor continue: ${snapshot.gates.canCursorContinue} — ${snapshot.gates.reasons.cursor}`,
    `- GitHub PR: ${snapshot.gates.canGitHubCreatePr} — ${snapshot.gates.reasons.github}`,
  ].join("\n");

  const sprintsMd = [
    "# Sprint Monitor",
    "",
    ...snapshot.sprintMonitor.map(
      (s) =>
        `- **${s.id}** ${s.name} — ${s.status} ${s.percent}% · files ${s.files} · deps ${s.dependencies.join(", ") || "none"}`,
    ),
  ].join("\n");

  const workersMd = [
    "# AI Workers",
    "",
    ...snapshot.workers.map(
      (w) =>
        `- **${w.name}** — ${w.status}${w.outdated ? " (OUTDATED)" : ""} · ${w.currentTask ?? "—"} · ${w.gateReason}`,
    ),
  ].join("\n");

  const depsMd = [
    "# Dependency Monitor",
    "",
    ...snapshot.dependencyBlocks.flatMap((d) => [
      `## ${d.sprintName}`,
      ...d.chain.map((c) => `- ${c}`),
      "",
    ]),
    snapshot.dependencyBlocks.length === 0 ? "- No blocks" : "",
  ].join("\n");

  const filesMd = [
    "# File Activity",
    "",
    ...snapshot.fileActivity.slice(0, 80).map(
      (f) => `- [${f.kind}] \`${f.path}\` — ${f.note}`,
    ),
  ].join("\n");

  const treeMd = [
    "# Live Project Tree",
    "",
    ...snapshot.liveTree.map(
      (n) => `- **${n.name}** [${n.layer}] — ${n.status} ${n.percent}%`,
    ),
  ].join("\n");

  const timelineMd = [
    "# AI Timeline",
    "",
    ...snapshot.timeline.map(
      (e) => `- ${e.at} · ${e.actor} · **${e.action}** — ${e.detail}`,
    ),
  ].join("\n");

  const readinessMd = [
    "# Readiness Dashboard",
    "",
    `Overall: **${snapshot.readiness.overall}%**`,
    "",
    ...snapshot.readiness.layers.map((l) => `- ${l.label}: ${l.percent}%`),
  ].join("\n");

  const recoveryMd = [
    "# Recovery",
    "",
    `Last sprint: ${snapshot.recovery.lastSprintId ?? "—"} (${snapshot.recovery.lastSprintName ?? ""})`,
    `Last file: ${snapshot.recovery.lastFile ?? "—"}`,
    `Last commit hint: ${snapshot.recovery.lastCommitHint ?? "—"}`,
    `Next action: ${snapshot.recovery.nextAction}`,
    "",
    "## Remaining tasks",
    ...snapshot.recovery.remainingTaskIds.map((id) => `- ${id}`),
    "",
    "## Resume",
    ...snapshot.recovery.resumeInstructions.map((r) => `- ${r}`),
  ].join("\n");

  const busMd = [
    "# AI Communication Bus",
    "",
    ...snapshot.communicationBus.map(
      (m) => `- ${m.from} → ${m.to} [${m.kind}]: ${m.payloadSummary}`,
    ),
  ].join("\n");

  const risksMd = [
    "# Risk Center",
    "",
    ...snapshot.risks.map(
      (r) => `- [${r.severity}] **${r.area}** — ${r.title}: ${r.detail}`,
    ),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "control-center",
      type: "folder",
      path: "control-center",
      generator: "documentation",
      phase: "PH-CONTROL",
      folderMode: "merge",
    },
    md("README.md", "control-center/README.md", overview),
    md("sprints.md", "control-center/sprints.md", sprintsMd),
    md("workers.md", "control-center/workers.md", workersMd),
    md("dependencies.md", "control-center/dependencies.md", depsMd),
    md("files.md", "control-center/files.md", filesMd),
    md("project-tree.md", "control-center/project-tree.md", treeMd),
    md("timeline.md", "control-center/timeline.md", timelineMd),
    md("readiness.md", "control-center/readiness.md", readinessMd),
    md("recovery.md", "control-center/recovery.md", recoveryMd),
    md("communication-bus.md", "control-center/communication-bus.md", busMd),
    md("risks.md", "control-center/risks.md", risksMd),
    {
      name: "control-center.json",
      type: "configuration",
      path: "control-center/control-center.json",
      generator: "documentation",
      phase: "PH-CONTROL",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.ai_development_control_center",
          startupName,
          overall: snapshot.readiness.overall,
          mvp: snapshot.mvp,
          gates: snapshot.gates,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-CONTROL",
    generator: "documentation",
    instructions,
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-CONTROL",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Control Center produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
