import type {
  AgentMessage,
  AutonomousWorker,
  ExecutionOsInputs,
  SupervisorDecision,
} from "../types";

/** AI Supervisor — observe, schedule, recover, delegate, optimize. Not an engineer. */
export function runSupervisor(input: {
  inputs: ExecutionOsInputs;
  workers: AutonomousWorker[];
  messages: AgentMessage[];
}): {
  mode: "observe" | "schedule" | "recover" | "delegate" | "optimize";
  summary: string;
  decisions: SupervisorDecision[];
  nextAction: string;
} {
  const decisions: SupervisorDecision[] = [];
  const now = new Date().toISOString();
  const { inputs, workers, messages } = input;
  const blockers = inputs.claudePackage?.productionReadiness.blockers ?? [];
  const remaining = inputs.cursorPackage?.recovery.remainingTaskIds.length ?? 0;
  const failures = inputs.orchestrator?.failures.length ?? 0;

  // Observe
  decisions.push({
    id: crypto.randomUUID(),
    kind: "schedule",
    summary: "Observed worker graph and dependency order",
    rationale: `Workers: ${workers.map((w) => `${w.name}=${w.state}`).join(", ")}`,
    targetWorker: null,
    sprintId: inputs.cursorPackage?.recovery.currentSprintId ?? null,
    approved: true,
    at: now,
  });

  // Schedule Cursor → Claude based on deps
  if (inputs.cursorPackage && !inputs.claudePackage) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "schedule",
      summary: "Assign Claude review after Cursor sprint readiness",
      rationale: "Dependency: Claude consumes Cursor workspace",
      targetWorker: "claude",
      sprintId: inputs.cursorPackage.recovery.currentSprintId,
      approved: true,
      at: now,
    });
  }

  if (inputs.cursorPackage && inputs.claudePackage && blockers.length === 0) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "advance",
      summary: "Advance Cursor → QA → GitHub automatically",
      rationale: "Completed Cursor+Claude work unlocks QA then GitHub RC",
      targetWorker: "qa",
      sprintId: inputs.cursorPackage.recovery.currentSprintId,
      approved: true,
      at: now,
    });
  }

  // Recover
  if (failures > 0 || (remaining > 0 && inputs.orchestrator?.recoveryPoint.resumeFrom)) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "recover",
      summary: "Resume from last checkpoint — no full pipeline restart",
      rationale: `resumeFrom=${inputs.orchestrator?.recoveryPoint.resumeFrom ?? "cursor"} · remaining=${remaining}`,
      targetWorker: "cursor",
      sprintId: inputs.cursorPackage?.recovery.currentSprintId ?? null,
      approved: true,
      at: now,
    });
  }

  // Negotiate reopen backend-only when security/backend issues
  if (blockers.some((b) => /security|backend|repository/i.test(b))) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "negotiate",
      summary: "Approved reopen — Backend only. No frontend rebuild.",
      rationale: "Claude security/backend finding scoped to backend layer",
      targetWorker: "cursor",
      sprintId: inputs.cursorPackage?.recovery.currentSprintId ?? null,
      approved: true,
      at: now,
    });
  }

  // Delegate specialized workers
  const blob = (inputs.claudePackage?.reviews ?? [])
    .map((r) => `${r.title} ${r.risks.join(" ")} ${r.findings.join(" ")}`)
    .join(" ");
  if (/security/i.test(blob)) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "delegate",
      summary: "Auto-delegate Security Worker",
      rationale: "Need security review → Security Worker",
      targetWorker: "security",
      sprintId: null,
      approved: true,
      at: now,
    });
  }
  if (/perf|performance/i.test(blob)) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "delegate",
      summary: "Auto-delegate Performance Worker",
      rationale: "Need performance review → Performance Worker",
      targetWorker: "performance",
      sprintId: null,
      approved: true,
      at: now,
    });
  }
  if (/\bapi\b/i.test(blob)) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "delegate",
      summary: "Auto-delegate API Worker",
      rationale: "Need API review → API Worker",
      targetWorker: "api",
      sprintId: null,
      approved: true,
      at: now,
    });
  }

  // Optimize from knowledge graph
  const hints = inputs.knowledgeGraph?.snapshot.experienceHints ?? [];
  if (hints.some((h) => /repository/i.test(h.pastFailure + h.prevention))) {
    decisions.push({
      id: crypto.randomUUID(),
      kind: "optimize",
      summary: "Prevent Repository-layer failure before Cursor continues",
      rationale: "Knowledge Graph: Cursor usually fails Repository Layer",
      targetWorker: "cursor",
      sprintId: inputs.cursorPackage?.recovery.currentSprintId ?? null,
      approved: true,
      at: now,
    });
  }

  const mode =
    failures > 0
      ? ("recover" as const)
      : decisions.some((d) => d.kind === "delegate")
        ? ("delegate" as const)
        : decisions.some((d) => d.kind === "optimize")
          ? ("optimize" as const)
          : decisions.some((d) => d.kind === "advance" || d.kind === "schedule")
            ? ("schedule" as const)
            : ("observe" as const);

  const nextAction =
    decisions.find((d) => d.kind === "recover")?.summary ??
    decisions.find((d) => d.kind === "negotiate")?.summary ??
    decisions.find((d) => d.kind === "advance")?.summary ??
    decisions.find((d) => d.kind === "delegate")?.summary ??
    "Continue observing worker bus";

  return {
    mode,
    summary: `Supervisor ${mode}: ${decisions.length} autonomous decisions · ${messages.length} bus messages · nobody clicks buttons`,
    decisions,
    nextAction,
  };
}
