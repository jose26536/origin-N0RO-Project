import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleBuildAgent } from "./assemble";
import type {
  BuildAgentInputs,
  BuildAgentPayload,
  BuildAgentSnapshot,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateBuildAgent(input: BuildAgentInputs): {
  package: Omit<
    BuildAgentPayload,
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
  const snapshot = assembleBuildAgent(input);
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
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportBuildAgentArtifacts(
  payload: BuildAgentPayload,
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
      phase: "PH-BUILD-AGENT",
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
      dependencies: payload.snapshot.dependencyGraph.edges.slice(0, 100).map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: BuildAgentSnapshot;
}) {
  const { startupName, snapshot: s } = input;

  const readme = [
    `# Build Agent — ${startupName}`,
    "",
    "Autonomous execution of approved Project Specification + Build Plan.",
    "No architecture decisions. No technology decisions. Execute only.",
    "",
    `Modules discovered: ${s.discovery.modules.length}`,
    `Parallel workers: ${new Set(s.assignments.map((a) => a.workerId)).size}`,
    `Incremental rebuild: ${s.incremental.rebuildModuleIds.length}`,
    `GitHub ready: ${s.gate.githubReady}`,
  ].join("\n");

  const workersMd = [
    "# Workers",
    "",
    ...s.assignments.map(
      (a) =>
        `- **${a.workerName}** → ${a.moduleName} [${a.status}] group=${a.parallelGroup} v${a.version}`,
    ),
  ].join("\n");

  const queueMd = [
    "# Module Queue",
    "",
    ...s.progress.modules.map(
      (m) => `- ${m.name} ${m.bar} ${m.percent}% [${m.status}]`,
    ),
  ].join("\n");

  const depsMd = [
    "# Dependency Graph",
    "",
    "```mermaid",
    s.dependencyGraph.mermaid,
    "```",
  ].join("\n");

  const incrMd = [
    "# Incremental Build",
    "",
    s.incremental.reason,
    "",
    `Changed: ${s.incremental.changedModuleIds.join(", ") || "—"}`,
    `Rebuild: ${s.incremental.rebuildModuleIds.join(", ") || "—"}`,
    `Skipped: ${s.incremental.skippedModuleIds.length}`,
  ].join("\n");

  const compileMd = [
    "# Compile Monitor",
    "",
    ...s.compile.map(
      (c) =>
        `- ${c.at} tsc=${c.typescript} build=${c.build} tests=${c.tests} pkg=${c.packageValidation} coverage=${c.coveragePercent}% (${c.durationMs}ms)`,
    ),
  ].join("\n");

  const mergeMd = [
    "# Merge",
    "",
    `Merged artifacts: ${s.merge.mergedArtifactCount}`,
    `silentMergeForbidden=${s.merge.silentMergeForbidden}`,
    "",
    ...s.merge.conflicts.map((c) => `- CONFLICT ${c.status}: ${c.detail}`),
  ].join("\n");

  const rollbackMd = [
    "# Rollback",
    "",
    ...s.rollbacks.map(
      (r) => `- ${r.failedModuleId} → checkpoint ${r.restoredCheckpointId}: ${r.detail}`,
    ),
  ].join("\n");

  const progressMd = [
    "# Progress",
    "",
    `Overall ${s.progress.overallPercent}%`,
    "",
    ...s.progress.modules.map((m) => `- ${m.name} ${m.bar}`),
  ].join("\n");

  const timelineMd = [
    "# Timeline",
    "",
    ...s.timeline.map(
      (t) => `- ${t.clockLabel} **${t.actor}** ${t.action} — ${t.detail}`,
    ),
  ].join("\n");

  const metricsMd = [
    "# Metrics",
    "",
    JSON.stringify(s.metrics, null, 2),
  ].join("\n");

  const checkpointsMd = [
    "# Checkpoints",
    "",
    ...s.checkpoints.map(
      (c) =>
        `- **${c.moduleName}** [${c.validation}] worker=${c.workerId} resumable=${c.resumable} @ ${c.timestamp}`,
    ),
  ].join("\n");

  const auditMd = [
    "# Audit Trail",
    "",
    ...s.auditTrail.map((a) => `- ${a.at} **${a.actor}** ${a.action}: ${a.detail}`),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "build-agent",
      type: "folder",
      path: "build-agent",
      generator: "documentation",
      phase: "PH-BUILD-AGENT",
      folderMode: "merge",
    },
    md("README.md", "build-agent/README.md", readme),
    md("workers.md", "build-agent/workers.md", workersMd),
    md("module-queue.md", "build-agent/module-queue.md", queueMd),
    md("dependency-graph.md", "build-agent/dependency-graph.md", depsMd),
    md("incremental.md", "build-agent/incremental.md", incrMd),
    md("compile.md", "build-agent/compile.md", compileMd),
    md("merge.md", "build-agent/merge.md", mergeMd),
    md("rollback.md", "build-agent/rollback.md", rollbackMd),
    md("progress.md", "build-agent/progress.md", progressMd),
    md("timeline.md", "build-agent/timeline.md", timelineMd),
    md("metrics.md", "build-agent/metrics.md", metricsMd),
    md("checkpoints.md", "build-agent/checkpoints.md", checkpointsMd),
    md("audit.md", "build-agent/audit.md", auditMd),
    {
      name: "build-agent.json",
      type: "configuration",
      path: "build-agent/build-agent.json",
      generator: "documentation",
      phase: "PH-BUILD-AGENT",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.autonomous_build_agent",
          startupName,
          constraints: s.constraints,
          gate: s.gate,
          metrics: s.metrics,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-BUILD-AGENT",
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
    phase: "PH-BUILD-AGENT",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Build Agent produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
