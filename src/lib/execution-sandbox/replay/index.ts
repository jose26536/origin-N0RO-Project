import type {
  ReplayFrame,
  SandboxInputs,
  SandboxTimelineEntry,
  SuiteResult,
} from "../types";

/** Replay any sprint — reconstruct Cursor / Claude / QA / Bus / Timeline / Recovery. */
export function buildReplay(input: {
  inputs: SandboxInputs;
  suites: SuiteResult[];
}): {
  sprintId: string | null;
  frames: ReplayFrame[];
  reconstructable: boolean;
} {
  const eos = input.inputs.executionOs;
  const cursor = input.inputs.cursorPackage;
  const sprintId = cursor?.recovery.currentSprintId ?? null;
  const frames: ReplayFrame[] = [];

  if (eos) {
    for (const t of eos.snapshot.timeline) {
      frames.push({
        id: `rp-${t.id}`,
        at: t.at,
        clockLabel: t.clockLabel,
        actor: t.actor,
        action: t.action,
        detail: t.detail,
      });
    }
    for (const m of eos.snapshot.bus.slice(0, 20)) {
      frames.push({
        id: `rp-bus-${m.id}`,
        at: m.at,
        clockLabel: "bus",
        actor: m.from,
        action: m.type,
        detail: `→ ${m.to}: ${m.payload}`,
      });
    }
    for (const c of eos.snapshot.recovery.checkpoints.slice(0, 5)) {
      frames.push({
        id: `rp-rec-${c.id}`,
        at: new Date().toISOString(),
        clockLabel: "recovery",
        actor: c.workerId,
        action: "Recovery checkpoint",
        detail: `file=${c.lastFile ?? "—"} package=${c.lastPackage ?? "—"}`,
      });
    }
  } else {
    frames.push({
      id: "rp-cursor",
      at: cursor?.updatedAt ?? new Date().toISOString(),
      clockLabel: "exec",
      actor: "cursor",
      action: "Cursor finished",
      detail: sprintId ? `Sprint ${sprintId}` : "No sprint id",
    });
    if (input.inputs.claudePackage) {
      frames.push({
        id: "rp-claude",
        at: input.inputs.claudePackage.updatedAt,
        clockLabel: "exec",
        actor: "claude",
        action: "Claude review",
        detail: `${input.inputs.claudePackage.reviews.length} sections`,
      });
    }
  }

  for (const s of input.suites) {
    frames.push({
      id: `rp-suite-${s.id}`,
      at: new Date().toISOString(),
      clockLabel: "sandbox",
      actor: "sandbox",
      action: s.name,
      detail: s.summary,
    });
  }

  frames.sort((a, b) => a.at.localeCompare(b.at));
  return {
    sprintId,
    frames,
    reconstructable: frames.length > 0,
  };
}

export function buildSandboxTimeline(input: {
  suites: SuiteResult[];
  githubUnlocked: boolean;
}): SandboxTimelineEntry[] {
  const base = new Date();
  const entries: SandboxTimelineEntry[] = [
    {
      id: "tl-0",
      at: base.toISOString(),
      clockLabel: format(base),
      stage: "Cursor finished",
      result: "INFO",
      detail: "Sprint artifacts submitted to Sandbox",
    },
  ];

  let offset = 1;
  const order = [
    "architecture",
    "security",
    "performance",
    "coverage",
    "build",
    "packages",
    "ai-decision",
    "ai-diff",
  ];
  for (const id of order) {
    const suite = input.suites.find((s) => s.id === id);
    if (!suite) continue;
    const at = new Date(base.getTime() + offset * 60_000);
    entries.push({
      id: `tl-${id}`,
      at: at.toISOString(),
      clockLabel: format(at),
      stage: suite.name,
      result: suite.result,
      detail: suite.summary,
    });
    offset++;
  }

  const end = new Date(base.getTime() + offset * 60_000);
  entries.push({
    id: "tl-github",
    at: end.toISOString(),
    clockLabel: format(end),
    stage: input.githubUnlocked ? "GitHub unlocked" : "GitHub locked",
    result: input.githubUnlocked ? "PASS" : "FAIL",
    detail: input.githubUnlocked
      ? "Sandbox PASS — Release Candidate path open"
      : "No artifact reaches GitHub before Sandbox PASS",
  });

  return entries;
}

function format(d: Date): string {
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
