import { buildAgentBus, searchMessages } from "../bus";
import { buildAutonomousWorkers } from "../workers";
import { runSupervisor } from "../supervisor";
import { buildRecoveryEngine } from "../recovery";
import { buildNegotiations } from "../negotiation";
import { buildDelegations } from "../delegation";
import { buildExecutionGraph } from "../execution-graph";
import { buildExecutionTimeline, buildHeatmap } from "../timeline";
import {
  buildCollaborationMetrics,
  buildLearningInsights,
} from "../insights";
import type {
  ExecutionOsInputs,
  ExecutionOsSnapshot,
  ExecWorkerState,
} from "../types";

export function assembleExecutionOs(
  input: ExecutionOsInputs,
): ExecutionOsSnapshot {
  const workers = buildAutonomousWorkers(input);
  const allMessages = buildAgentBus(input);
  const bus = input.messageQuery
    ? searchMessages(allMessages, input.messageQuery)
    : allMessages;
  const supervisor = runSupervisor({ inputs: input, workers, messages: bus });
  const recovery = buildRecoveryEngine(input);
  const negotiations = buildNegotiations(input);
  const delegations = buildDelegations(input);

  const workerStates: Record<string, ExecWorkerState | "pending"> = {};
  for (const w of workers) workerStates[w.id] = w.state;

  const executionGraph = buildExecutionGraph({
    projectSpecification: input.projectSpecification,
    buildPlan: input.buildPlan,
    cursorPackage: input.cursorPackage,
    workerStates,
  });

  const timeline = buildExecutionTimeline({
    inputs: input,
    messages: bus,
    workers,
  });
  const heatmap = buildHeatmap(workers);
  const metrics = buildCollaborationMetrics({
    workers,
    messages: bus,
    negotiations,
    checkpoints: recovery.checkpoints,
    inputs: input,
  });
  const insights = buildLearningInsights({
    inputs: input,
    decisions: supervisor.decisions,
    negotiations,
  });

  const blockers =
    input.claudePackage?.productionReadiness.blockers.length ?? 0;
  const sprint = input.cursorPackage?.sprints.find(
    (s) => s.id === input.cursorPackage?.recovery.currentSprintId,
  );
  const closed =
    Boolean(input.githubPackage) &&
    blockers === 0 &&
    Boolean(input.claudePackage);

  const auditTrail = supervisor.decisions.map((d) => ({
    id: d.id,
    at: d.at,
    actor: "AI Supervisor",
    decision: `${d.kind}: ${d.summary} — ${d.rationale}`,
  }));

  return {
    supervisor,
    workers,
    bus,
    negotiations,
    delegations,
    recovery,
    executionGraph,
    timeline,
    heatmap,
    metrics,
    insights,
    sprintStatus: {
      currentSprintId: input.cursorPackage?.recovery.currentSprintId ?? null,
      currentSprintName: sprint?.name ?? null,
      closed,
      advanceReady: closed || (Boolean(input.claudePackage) && blockers === 0),
    },
    auditTrail,
  };
}
