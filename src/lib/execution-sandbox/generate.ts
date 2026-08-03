import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleSandbox } from "./assemble";
import type {
  SandboxInputs,
  SandboxPayload,
  SandboxSnapshot,
  TrustStore,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateSandbox(input: SandboxInputs): {
  package: Omit<
    SandboxPayload,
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
  nextTrust: TrustStore;
  uagErrors: string[];
} {
  const { snapshot, nextTrust } = assembleSandbox(input);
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
    nextTrust,
    uagErrors: viaUag.errors,
  };
}

export function exportSandboxArtifacts(
  payload: SandboxPayload,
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
      phase: "PH-SANDBOX",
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
  snapshot: SandboxSnapshot;
}) {
  const { startupName, snapshot } = input;
  const s = snapshot;

  const readme = [
    `# Execution Sandbox — ${startupName}`,
    "",
    "Isolated sprint verification. No artifact reaches GitHub before Sandbox PASS.",
    "",
    `Gate: ${s.gate.overall}`,
    `GitHub unlocked: ${s.gate.githubUnlocked}`,
    `Sprint: ${s.sprintName ?? s.sprintId ?? "n/a"}`,
    "",
    s.gate.reason,
  ].join("\n");

  const suiteMd = (suite: (typeof s.suites)[keyof typeof s.suites]) =>
    [
      `# ${suite.name}`,
      "",
      suite.summary,
      "",
      ...suite.checks.map(
        (c) =>
          `- **[${c.result}]** ${c.name} — ${c.detail} _(ref: ${c.auditableRef})_`,
      ),
    ].join("\n");

  const scoresMd = [
    "# Worker Scores",
    "",
    ...s.workerScores.map(
      (w) =>
        `- **${w.name}** trust=${w.trustScore} success=${w.successRate}% recovery=${w.recoveryRate}% bugs=${w.bugDensity} rework=${w.reworkCount} arch=${w.architectureAccuracy}% review=${w.reviewAccuracy}%`,
    ),
    "",
    "## Supervisor routing",
    ...s.supervisorRouting.map(
      (r) => `- ${r.decision} → **${r.workerId}** (trust ${r.basedOnTrust})`,
    ),
  ].join("\n");

  const replayMd = [
    "# Execution Replay",
    "",
    `Sprint: ${s.replay.sprintId ?? "n/a"} · reconstructable=${s.replay.reconstructable}`,
    "",
    ...s.replay.frames.map(
      (f) => `- ${f.clockLabel} **${f.actor}** ${f.action} — ${f.detail}`,
    ),
  ].join("\n");

  const timelineMd = [
    "# Sandbox Timeline",
    "",
    ...s.timeline.map(
      (t) => `- ${t.clockLabel} **${t.stage}** [${t.result}] — ${t.detail}`,
    ),
  ].join("\n");

  const feedbackMd = [
    "# AI Feedback Loop",
    "",
    ...s.feedback.map(
      (f) => `- Sandbox → **${f.to}**: ${f.issue} → Fix: ${f.requiredFix}`,
    ),
  ].join("\n");

  const validationMd = [
    "# Validation Gate",
    "",
    `overall=${s.gate.overall}`,
    `githubUnlocked=${s.gate.githubUnlocked}`,
    `sprintApprovable=${s.gate.sprintApprovable}`,
    "",
    ...s.gate.blockingFailures.map((b) => `- BLOCK: ${b}`),
  ].join("\n");

  const auditMd = [
    "# Audit Trail",
    "",
    ...s.auditTrail.map((a) => `- [${a.result}] ${a.detail}`),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "execution-sandbox",
      type: "folder",
      path: "execution-sandbox",
      generator: "documentation",
      phase: "PH-SANDBOX",
      folderMode: "merge",
    },
    md("README.md", "execution-sandbox/README.md", readme),
    md("build.md", "execution-sandbox/build.md", suiteMd(s.suites.build)),
    md(
      "architecture.md",
      "execution-sandbox/architecture.md",
      suiteMd(s.suites.architecture),
    ),
    md("coverage.md", "execution-sandbox/coverage.md", suiteMd(s.suites.coverage)),
    md("packages.md", "execution-sandbox/packages.md", suiteMd(s.suites.packages)),
    md("security.md", "execution-sandbox/security.md", suiteMd(s.suites.security)),
    md(
      "performance.md",
      "execution-sandbox/performance.md",
      suiteMd(s.suites.performance),
    ),
    md("ai-diff.md", "execution-sandbox/ai-diff.md", suiteMd(s.suites.aiDiff)),
    md("worker-scores.md", "execution-sandbox/worker-scores.md", scoresMd),
    md("replay.md", "execution-sandbox/replay.md", replayMd),
    md("timeline.md", "execution-sandbox/timeline.md", timelineMd),
    md("feedback.md", "execution-sandbox/feedback.md", feedbackMd),
    md("validation.md", "execution-sandbox/validation.md", validationMd),
    md("audit.md", "execution-sandbox/audit.md", auditMd),
    {
      name: "sandbox.json",
      type: "configuration",
      path: "execution-sandbox/sandbox.json",
      generator: "documentation",
      phase: "PH-SANDBOX",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.execution_sandbox_verification",
          startupName,
          gate: s.gate,
          trustVersion: s.trust.version,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-SANDBOX",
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
    phase: "PH-SANDBOX",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Sandbox produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
