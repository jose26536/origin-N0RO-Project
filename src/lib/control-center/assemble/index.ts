import { buildSprintMonitor } from "../sprint-monitor";
import { buildAiWorkers } from "../workers";
import { buildDependencyMonitor } from "../dependency-monitor";
import { buildFileActivity } from "../file-activity";
import { buildLiveProjectTree } from "../project-tree";
import { buildTimeline } from "../timeline";
import { buildReadinessDashboard } from "../readiness";
import { buildRecoverySnapshot } from "../recovery";
import { buildCommunicationBus } from "../communication-bus";
import { buildRiskCenter } from "../risk-center";
import type { ControlCenterInputs, ControlCenterSnapshot } from "../types";

export function assembleControlCenterSnapshot(
  input: ControlCenterInputs,
): ControlCenterSnapshot {
  const sprintMonitor = buildSprintMonitor(input.cursorPackage);
  const workers = buildAiWorkers({
    projectSpecification: input.projectSpecification,
    cursor: input.cursorPackage,
    claude: input.claudePackage,
    github: input.githubPackage,
    orchestrator: input.orchestrator,
  });
  const dependencyBlocks = buildDependencyMonitor(sprintMonitor);
  const fileActivity = buildFileActivity({
    cursor: input.cursorPackage,
    claude: input.claudePackage,
  });
  const liveTree = buildLiveProjectTree({
    projectSpecification: input.projectSpecification,
    sprints: sprintMonitor,
  });
  const timeline = buildTimeline({
    cursor: input.cursorPackage,
    claude: input.claudePackage,
    github: input.githubPackage,
    orchestrator: input.orchestrator,
  });
  const readiness = buildReadinessDashboard({
    projectSpecification: input.projectSpecification,
    sprints: sprintMonitor,
  });
  const recovery = buildRecoverySnapshot(input.cursorPackage);
  const communicationBus = buildCommunicationBus({
    cursor: input.cursorPackage,
    claude: input.claudePackage,
    github: input.githubPackage,
    orchestrator: input.orchestrator,
  });
  const risks = buildRiskCenter({
    projectSpecification: input.projectSpecification,
    claude: input.claudePackage,
    sprints: sprintMonitor,
  });

  const remainingSprints = sprintMonitor.filter(
    (s) => s.status !== "completed",
  ).length;
  const remainingTasks = recovery.remainingTaskIds.length;
  const blockers = [
    ...dependencyBlocks.map((d) => `${d.sprintName} → ${d.waitingOn}`),
    ...workers.filter((w) => w.outdated).map((w) => `${w.name} package outdated`),
    ...risks.filter((r) => r.severity === "high").slice(0, 5).map((r) => r.title),
  ];

  const mvp: ControlCenterSnapshot["mvp"] = {
    overallPercent: readiness.overall,
    remainingSprints,
    remainingTasks,
    blockers,
    answer:
      remainingSprints === 0 && remainingTasks === 0
        ? "MVP execution complete from Control Center perspective — advance production gate"
        : `${readiness.overall}% overall · ${remainingSprints} sprints and ${remainingTasks} tasks remain · ${blockers.length} blockers`,
  };

  const cursorWorker = workers.find((w) => w.id === "cursor");
  const claudeWorker = workers.find((w) => w.id === "claude");
  const githubWorker = workers.find((w) => w.id === "github");

  const canClaudeReview =
    Boolean(input.cursorPackage) &&
    Boolean(input.claudePackage) &&
    !(claudeWorker?.outdated ?? true);
  const canCursorContinue =
    Boolean(input.cursorPackage) &&
    (cursorWorker?.status === "working" ||
      cursorWorker?.status === "idle" ||
      cursorWorker?.status === "waiting") &&
    !(cursorWorker?.outdated ?? true);
  const canGitHubCreatePr =
    Boolean(input.githubPackage) &&
    Boolean(input.claudePackage) &&
    (input.claudePackage?.productionReadiness.blockers.length ?? 1) === 0 &&
    !(githubWorker?.outdated ?? true);

  return {
    sprintMonitor,
    workers,
    dependencyBlocks,
    fileActivity,
    liveTree,
    timeline,
    readiness,
    recovery,
    communicationBus,
    risks,
    mvp,
    gates: {
      canClaudeReview,
      canCursorContinue,
      canGitHubCreatePr,
      reasons: {
        claude: claudeWorker?.gateReason ?? "Claude unavailable",
        cursor: cursorWorker?.gateReason ?? "Cursor unavailable",
        github: githubWorker?.gateReason ?? "GitHub unavailable",
      },
    },
  };
}
