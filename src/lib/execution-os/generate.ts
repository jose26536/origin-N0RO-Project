import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleExecutionOs } from "./assemble";
import type {
  ExecutionOsInputs,
  ExecutionOsPayload,
  ExecutionOsSnapshot,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateExecutionOs(input: ExecutionOsInputs): {
  package: Omit<
    ExecutionOsPayload,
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
  const snapshot = assembleExecutionOs(input);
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
      snapshot,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportExecutionOsArtifacts(
  payload: ExecutionOsPayload,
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
      phase: "PH-EXEC-OS",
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
      dependencies: payload.snapshot.executionGraph.edges.slice(0, 100).map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: ExecutionOsSnapshot;
}) {
  const { startupName, snapshot } = input;

  const readme = [
    `# AI Execution OS — ${startupName}`,
    "",
    "Autonomous multi-agent coordination. Workers exchange messages, negotiate, recover, and advance — nobody clicks buttons.",
    "",
    `Supervisor mode: ${snapshot.supervisor.mode}`,
    `Collaboration score: ${snapshot.metrics.collaborationScore}`,
    `Bus messages: ${snapshot.bus.length}`,
    `Decisions: ${snapshot.supervisor.decisions.length}`,
    "",
    "Workers never generate code outside their responsibility.",
  ].join("\n");

  const supervisorMd = [
    "# Supervisor",
    "",
    snapshot.supervisor.summary,
    "",
    `Next: ${snapshot.supervisor.nextAction}`,
    "",
    ...snapshot.supervisor.decisions.map(
      (d) =>
        `- **[${d.kind}]** ${d.summary} — ${d.rationale} (${d.approved ? "approved" : "held"})`,
    ),
  ].join("\n");

  const workersMd = [
    "# Workers",
    "",
    ...snapshot.workers.map(
      (w) =>
        `- **${w.name}** [${w.state}] — ${w.role} · ${w.currentTask ?? "—"} · ${w.responsibility}`,
    ),
  ].join("\n");

  const busMd = [
    "# Live Bus / Messages",
    "",
    ...snapshot.bus.map(
      (m) =>
        `- FROM **${m.from}** TO **${m.to}** TYPE **${m.type}** · ${m.payload} (${m.at})`,
    ),
  ].join("\n");

  const delegationMd = [
    "# Delegation",
    "",
    ...snapshot.delegations.map(
      (d) =>
        `- ${d.reason} → **${d.toWorker}** (${d.specialty}) · ${d.status} · automatic=${d.automatic}`,
    ),
  ].join("\n");

  const negotiationMd = [
    "# Negotiation",
    "",
    ...snapshot.negotiations.map(
      (n) =>
        `- **${n.topic}** [${n.status}] scope=${n.scope}\n  - Issue: ${n.issue}\n  - Ruling: ${n.supervisorRuling}`,
    ),
  ].join("\n");

  const recoveryMd = [
    "# Recovery",
    "",
    `Engine: ${snapshot.recovery.engineStatus}`,
    "",
    ...snapshot.recovery.checkpoints.map(
      (c) =>
        `- **${c.workerId}** file=${c.lastFile ?? "—"} artifact=${c.lastArtifact ?? "—"} package=${c.lastPackage ?? "—"} test=${c.lastTest ?? "—"} · resumeWithoutFullRestart=${c.canResumeWithoutFullRestart}`,
    ),
  ].join("\n");

  const graphMd = [
    "# Execution Graph",
    "",
    "```mermaid",
    snapshot.executionGraph.mermaid,
    "```",
  ].join("\n");

  const timelineMd = [
    "# Execution Timeline",
    "",
    ...snapshot.timeline.map(
      (t) => `- ${t.clockLabel} **${t.actor}** ${t.action} — ${t.detail}`,
    ),
  ].join("\n");

  const metricsMd = [
    "# Metrics",
    "",
    `Collaboration score: ${snapshot.metrics.collaborationScore}`,
    `Retries: ${snapshot.metrics.retries}`,
    `Failures: ${snapshot.metrics.failures}`,
    `Recoveries: ${snapshot.metrics.recoveries}`,
    `Idle minutes: ${snapshot.metrics.idleMinutes}`,
    `Blocked minutes: ${snapshot.metrics.blockedMinutes}`,
    `Throughput: ${snapshot.metrics.throughput}`,
    "",
    "## Heatmap",
    ...snapshot.heatmap.map((h) => `- ${h.name} ${h.bar}`),
  ].join("\n");

  const insightsMd = [
    "# Insights",
    "",
    ...snapshot.insights.map(
      (i) =>
        `- **${i.title}** — ${i.detail}${i.prevention ? ` · Prevent: ${i.prevention}` : ""}`,
    ),
  ].join("\n");

  const auditMd = [
    "# Audit Trail",
    "",
    ...snapshot.auditTrail.map(
      (a) => `- ${a.at} **${a.actor}** — ${a.decision}`,
    ),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "execution-os",
      type: "folder",
      path: "execution-os",
      generator: "documentation",
      phase: "PH-EXEC-OS",
      folderMode: "merge",
    },
    md("README.md", "execution-os/README.md", readme),
    md("supervisor.md", "execution-os/supervisor.md", supervisorMd),
    md("workers.md", "execution-os/workers.md", workersMd),
    md("bus.md", "execution-os/bus.md", busMd),
    md("delegation.md", "execution-os/delegation.md", delegationMd),
    md("negotiation.md", "execution-os/negotiation.md", negotiationMd),
    md("recovery.md", "execution-os/recovery.md", recoveryMd),
    md("execution-graph.md", "execution-os/execution-graph.md", graphMd),
    md("timeline.md", "execution-os/timeline.md", timelineMd),
    md("metrics.md", "execution-os/metrics.md", metricsMd),
    md("insights.md", "execution-os/insights.md", insightsMd),
    md("audit.md", "execution-os/audit.md", auditMd),
    {
      name: "execution-os.json",
      type: "configuration",
      path: "execution-os/execution-os.json",
      generator: "documentation",
      phase: "PH-EXEC-OS",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.autonomous_multi_agent_execution_os",
          startupName,
          supervisorMode: snapshot.supervisor.mode,
          collaborationScore: snapshot.metrics.collaborationScore,
          messageCount: snapshot.bus.length,
          decisionCount: snapshot.supervisor.decisions.length,
          sprintClosed: snapshot.sprintStatus.closed,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-EXEC-OS",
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
    phase: "PH-EXEC-OS",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Execution OS produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
