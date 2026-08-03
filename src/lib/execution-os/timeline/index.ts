import type {
  AgentMessage,
  AutonomousWorker,
  ExecutionOsInputs,
  HeatmapBar,
  TimelineEntry,
} from "../types";

/** Synthetic but deterministic execution timeline from package timestamps. */
export function buildExecutionTimeline(input: {
  inputs: ExecutionOsInputs;
  messages: AgentMessage[];
  workers: AutonomousWorker[];
}): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const base = pickBaseTime(input.inputs);

  const steps: Array<{
    offsetMin: number;
    actor: TimelineEntry["actor"];
    action: string;
    detail: string;
  }> = [
    {
      offsetMin: 0,
      actor: "supervisor",
      action: "Execution OS armed",
      detail: "Supervisor observing dependency graph",
    },
  ];

  if (input.inputs.cursorPackage) {
    steps.push({
      offsetMin: 2,
      actor: "cursor",
      action: "Cursor Started",
      detail: `Recovery sprint ${input.inputs.cursorPackage.recovery.currentSprintId ?? "n/a"}`,
    });
    steps.push({
      offsetMin: 11,
      actor: "cursor",
      action: "Backend Done",
      detail: "Sprint work ready — request Claude review",
    });
  }
  if (input.inputs.claudePackage) {
    steps.push({
      offsetMin: 13,
      actor: "claude",
      action: "Claude Review",
      detail: `${input.inputs.claudePackage.reviews.length} review sections`,
    });
  }
  if (input.inputs.claudePackage) {
    const blockers = input.inputs.claudePackage.productionReadiness.blockers;
    if (blockers.length === 0) {
      steps.push({
        offsetMin: 20,
        actor: "qa",
        action: "QA",
        detail: "All tests passed",
      });
    } else {
      steps.push({
        offsetMin: 20,
        actor: "qa",
        action: "QA Failure",
        detail: blockers[0]!,
      });
      steps.push({
        offsetMin: 22,
        actor: "supervisor",
        action: "Recovery",
        detail: "Resume Cursor from checkpoint",
      });
    }
  }
  if (
    input.inputs.githubPackage &&
    (input.inputs.claudePackage?.productionReadiness.blockers.length ?? 1) === 0
  ) {
    steps.push({
      offsetMin: 27,
      actor: "github",
      action: "GitHub",
      detail: "Ready. Open Release Candidate.",
    });
    steps.push({
      offsetMin: 28,
      actor: "supervisor",
      action: "Sprint Closed",
      detail: "Autonomous advance complete",
    });
  }

  for (const [i, step] of steps.entries()) {
    const at = addMinutes(base, step.offsetMin);
    entries.push({
      id: `tl-${i}`,
      at: at.toISOString(),
      clockLabel: formatClock(at),
      actor: step.actor,
      action: step.action,
      detail: step.detail,
    });
  }

  return entries;
}

export function buildHeatmap(workers: AutonomousWorker[]): HeatmapBar[] {
  const weight: Record<string, number> = {
    running: 10,
    review: 8,
    recovering: 7,
    waiting: 4,
    blocked: 3,
    failed: 2,
    completed: 6,
    idle: 1,
  };
  const bars = workers
    .filter((w) => w.id !== "supervisor")
    .map((w) => ({
      workerId: w.id,
      name: w.name,
      units: weight[w.state] ?? 1,
      maxUnits: 10,
      bar: "",
    }));
  const max = Math.max(...bars.map((b) => b.units), 1);
  return bars.map((b) => ({
    ...b,
    maxUnits: max,
    bar: "█".repeat(Math.max(1, Math.round((b.units / max) * 10))),
  }));
}

function pickBaseTime(inputs: ExecutionOsInputs): Date {
  const candidates = [
    inputs.cursorPackage?.updatedAt,
    inputs.claudePackage?.updatedAt,
    inputs.githubPackage?.updatedAt,
    inputs.orchestrator?.updatedAt,
  ].filter(Boolean) as string[];
  const t = candidates.sort()[0];
  return t ? new Date(t) : new Date();
}

function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

function formatClock(d: Date): string {
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
