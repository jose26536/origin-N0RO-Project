import type {
  AutonomousWorker,
  ExecWorkerState,
  ExecutionOsInputs,
} from "../types";

/** Derive autonomous worker states from packages + orchestrator checkpoints. */
export function buildAutonomousWorkers(
  input: ExecutionOsInputs,
): AutonomousWorker[] {
  const specVersion = input.projectSpecification.version;
  const orch = input.orchestrator;
  const cursorCp = orch?.checkpoints.find((c) => c.packageId === "cursor");
  const claudeCp = orch?.checkpoints.find((c) => c.packageId === "claude");
  const qaCp = orch?.checkpoints.find((c) => c.packageId === "qa");
  const githubCp = orch?.checkpoints.find((c) => c.packageId === "github");

  const blockers = input.claudePackage?.productionReadiness.blockers.length ?? 0;
  const remaining = input.cursorPackage?.recovery.remainingTaskIds.length ?? 0;
  const hasSecurity = (input.claudePackage?.reviews ?? []).some(
    (r) => /security/i.test(r.title) || r.risks.some((x) => /security/i.test(x)),
  );
  const hasPerf = (input.claudePackage?.reviews ?? []).some(
    (r) => /perf|performance/i.test(r.title + r.findings.join(" ")),
  );
  const hasApi = (input.claudePackage?.reviews ?? []).some((r) =>
    /api/i.test(r.title),
  );

  const supervisorState: ExecWorkerState =
    !input.cursorPackage && !input.claudePackage
      ? "waiting"
      : orch?.failures.length
        ? "recovering"
        : "running";

  return [
    {
      id: "supervisor",
      name: "AI Supervisor",
      role: "Observe · Schedule · Recover · Delegate · Optimize",
      state: supervisorState,
      currentTask: "Coordinate autonomous workers",
      responsibility: "Never implements. Never reviews code. Orchestrates only.",
      waitingOn: null,
      canActAutonomously: true,
      lastMessageAt: new Date().toISOString(),
    },
    {
      id: "cursor",
      name: "Cursor",
      role: "Implementation worker",
      state: stateFrom({
        missing: !input.cursorPackage,
        outdated:
          !!input.cursorPackage &&
          input.cursorPackage.projectSpecificationVersion !== specVersion,
        orch: cursorCp?.status,
        failed: cursorCp?.status === "failed" || remaining > 0 && blockers > 0,
        recovering: Boolean(orch?.recoveryPoint.resumeFrom && remaining > 0),
        review: false,
        completed: remaining === 0 && Boolean(input.cursorPackage),
        running: Boolean(input.cursorPackage?.recovery.currentSprintId),
      }),
      currentTask: input.cursorPackage?.recovery.currentSprintId
        ? `Sprint ${input.cursorPackage.recovery.currentSprintId}`
        : null,
      responsibility: "Implementation within Cursor Package boundaries only",
      waitingOn: blockers > 0 ? "Claude/QA findings" : null,
      canActAutonomously: Boolean(input.cursorPackage),
      lastMessageAt: input.cursorPackage?.updatedAt ?? null,
    },
    {
      id: "claude",
      name: "Claude",
      role: "Principal reviewer",
      state: stateFrom({
        missing: !input.claudePackage,
        outdated:
          !!input.claudePackage &&
          input.claudePackage.projectSpecificationVersion !== specVersion,
        orch: claudeCp?.status,
        failed: false,
        recovering: false,
        review: Boolean(input.claudePackage),
        completed:
          input.claudePackage?.status === "completed" ||
          input.claudePackage?.status === "approved",
        running: Boolean(input.cursorPackage) && !input.claudePackage,
      }),
      currentTask: input.claudePackage
        ? `${input.claudePackage.reviews.length} reviews`
        : "Waiting for Cursor Review Request",
      responsibility: "Review only — no implementation",
      waitingOn: !input.cursorPackage ? "Cursor" : null,
      canActAutonomously: Boolean(input.cursorPackage),
      lastMessageAt: input.claudePackage?.updatedAt ?? null,
    },
    {
      id: "qa",
      name: "QA",
      role: "Quality gate",
      state: stateFrom({
        missing: !qaCp && !input.claudePackage,
        outdated: false,
        orch: qaCp?.status,
        failed: qaCp?.status === "failed" || blockers > 0,
        recovering: false,
        review: qaCp?.status === "running",
        completed: qaCp?.status === "completed" || qaCp?.status === "skipped",
        running: Boolean(input.claudePackage) && blockers === 0,
      }),
      currentTask:
        blockers > 0
          ? `Failure: ${input.claudePackage?.productionReadiness.blockers[0]}`
          : "Validate surfaces",
      responsibility: "QA Package surfaces only — no app code",
      waitingOn: !input.claudePackage ? "Claude" : null,
      canActAutonomously: Boolean(input.claudePackage),
      lastMessageAt: input.claudePackage?.updatedAt ?? null,
    },
    {
      id: "github",
      name: "GitHub",
      role: "Collaboration / release",
      state: stateFrom({
        missing: !input.githubPackage,
        outdated:
          !!input.githubPackage &&
          input.githubPackage.projectSpecificationVersion !== specVersion,
        orch: githubCp?.status,
        failed: false,
        recovering: false,
        review: false,
        completed:
          Boolean(input.githubPackage) &&
          blockers === 0 &&
          (input.githubPackage?.status === "completed" ||
            input.githubPackage?.status === "approved"),
        running: Boolean(input.claudePackage) && blockers === 0,
      }),
      currentTask: input.githubPackage
        ? "Open Release Candidate"
        : "Waiting for QA Approved",
      responsibility: "Collaboration workspace only — no application code",
      waitingOn: blockers > 0 ? "QA" : !input.claudePackage ? "Claude" : null,
      canActAutonomously: blockers === 0 && Boolean(input.claudePackage),
      lastMessageAt: input.githubPackage?.updatedAt ?? null,
    },
    {
      id: "security",
      name: "Security Worker",
      role: "Specialized review",
      state: hasSecurity ? "review" : "idle",
      currentTask: hasSecurity ? "Security review delegated" : null,
      responsibility: "Security review only",
      waitingOn: null,
      canActAutonomously: hasSecurity,
      lastMessageAt: null,
    },
    {
      id: "performance",
      name: "Performance Worker",
      role: "Specialized review",
      state: hasPerf ? "review" : "idle",
      currentTask: hasPerf ? "Performance review delegated" : null,
      responsibility: "Performance review only",
      waitingOn: null,
      canActAutonomously: hasPerf,
      lastMessageAt: null,
    },
    {
      id: "api",
      name: "API Worker",
      role: "Specialized review",
      state: hasApi ? "review" : "idle",
      currentTask: hasApi ? "API review delegated" : null,
      responsibility: "API review only",
      waitingOn: null,
      canActAutonomously: hasApi,
      lastMessageAt: null,
    },
  ];
}

function stateFrom(input: {
  missing: boolean;
  outdated: boolean;
  orch: string | undefined;
  failed: boolean;
  recovering: boolean;
  review: boolean;
  completed: boolean | undefined;
  running: boolean;
}): ExecWorkerState {
  if (input.missing) return "idle";
  if (input.outdated) return "blocked";
  if (input.orch === "failed" || input.failed) return "failed";
  if (input.recovering || input.orch === "waiting") return "recovering";
  if (input.completed) return "completed";
  if (input.review) return "review";
  if (input.orch === "running" || input.running) return "running";
  if (input.orch === "waiting") return "waiting";
  return "waiting";
}
