import type {
  AgentMessage,
  AutonomousWorker,
  CollaborationMetrics,
  ExecutionOsInputs,
  LearningInsight,
  NegotiationThread,
  RecoveryCheckpoint,
  SupervisorDecision,
} from "../types";

export function buildCollaborationMetrics(input: {
  workers: AutonomousWorker[];
  messages: AgentMessage[];
  negotiations: NegotiationThread[];
  checkpoints: RecoveryCheckpoint[];
  inputs: ExecutionOsInputs;
}): CollaborationMetrics {
  const failures =
    (input.inputs.orchestrator?.failures.length ?? 0) +
    (input.inputs.claudePackage?.productionReadiness.blockers.length ?? 0);
  const recoveries = input.checkpoints.filter((c) =>
    c.resumeInstructions.some((r) => /resume|recover/i.test(r)),
  ).length;
  const retries = input.negotiations.filter((n) => n.status !== "rejected").length;
  const idle = input.workers.filter((w) => w.state === "idle").length * 5;
  const blocked = input.workers.filter(
    (w) => w.state === "blocked" || w.state === "failed",
  ).length * 8;
  const completed = input.workers.filter((w) => w.state === "completed").length;
  const throughput = Math.round(
    (completed / Math.max(1, input.workers.length)) * 100,
  );
  const collaborationScore = Math.max(
    0,
    Math.min(
      100,
      55 +
        throughput * 0.25 +
        Math.min(20, input.messages.length) -
        failures * 5 -
        blocked * 0.5,
    ),
  );

  return {
    retries,
    failures,
    recoveries,
    idleMinutes: idle,
    blockedMinutes: blocked,
    throughput,
    collaborationScore: Math.round(collaborationScore),
    notes: [
      `${input.messages.length} structured bus messages logged`,
      `${input.negotiations.length} negotiation threads`,
      recoveries > 0
        ? "Recovery available without full pipeline restart"
        : "Recovery engine armed",
    ],
  };
}

export function buildLearningInsights(input: {
  inputs: ExecutionOsInputs;
  decisions: SupervisorDecision[];
  negotiations: NegotiationThread[];
}): LearningInsight[] {
  const insights: LearningInsight[] = [];

  for (const h of input.inputs.knowledgeGraph?.snapshot.experienceHints.slice(0, 8) ?? []) {
    insights.push({
      id: `learn-${h.id}`,
      title: h.pastFailure.slice(0, 120),
      detail: `Knowledge Graph experience · severity ${h.severity}`,
      source: "knowledge_graph",
      prevention: h.prevention,
    });
  }

  if (
    input.negotiations.some((n) => n.scope === "security") ||
    (input.inputs.claudePackage?.reviews ?? []).some((r) =>
      /security/i.test(r.title),
    )
  ) {
    insights.push({
      id: "learn-security-first",
      title: "Claude always requests better security",
      detail: "Pattern: run Security Worker first on next project",
      source: "negotiation",
      prevention: "Auto-delegate Security Worker before Cursor deep implementation",
    });
  }

  if (
    input.inputs.knowledgeGraph?.snapshot.experienceHints.some((h) =>
      /repository/i.test(h.pastFailure),
    ) ||
    input.negotiations.some((n) => /repository/i.test(n.issue))
  ) {
    insights.push({
      id: "learn-repo-layer",
      title: "Cursor usually fails Repository Layer",
      detail: "Prevent on next project before Sprint start",
      source: "knowledge_graph",
      prevention: "Ensure Repository / persistence boundary exists first",
    });
  }

  for (const d of input.decisions.filter((x) => x.kind === "recover").slice(0, 3)) {
    insights.push({
      id: `learn-${d.id}`,
      title: d.summary,
      detail: d.rationale,
      source: "recovery",
      prevention: "Keep checkpoints — never restart full pipeline by default",
    });
  }

  return insights;
}
