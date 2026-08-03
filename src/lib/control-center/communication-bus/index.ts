import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { BusMessage } from "../types";

/** Deterministic AI communication bus — no manual copy/paste. */
export function buildCommunicationBus(input: {
  cursor: CursorPackagePayload | null;
  claude: ClaudePackagePayload | null;
  github: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
}): BusMessage[] {
  const messages: BusMessage[] = [];
  const now = new Date().toISOString();

  if (input.cursor) {
    messages.push({
      id: crypto.randomUUID(),
      from: "cursor",
      to: "claude",
      kind: "sprint_workspace_ready",
      payloadSummary: `${input.cursor.sprints.length} sprints / recovery at ${input.cursor.recovery.currentSprintId ?? "none"}`,
      at: input.cursor.updatedAt,
    });
  }

  if (input.claude) {
    messages.push({
      id: crypto.randomUUID(),
      from: "claude",
      to: "qa",
      kind: "review_complete",
      payloadSummary: `Production readiness ${input.claude.productionReadiness.score}; blockers ${input.claude.productionReadiness.blockers.length}`,
      at: input.claude.updatedAt,
    });
    messages.push({
      id: crypto.randomUUID(),
      from: "claude",
      to: "github",
      kind: "review_gate",
      payloadSummary: "Principal review available for PR checklist",
      at: input.claude.updatedAt,
    });
  }

  if (input.github) {
    messages.push({
      id: crypto.randomUUID(),
      from: "github",
      to: "cursor",
      kind: "collaboration_workspace",
      payloadSummary: `${input.github.milestones.length} milestones / PR template ready`,
      at: input.github.updatedAt,
    });
  }

  if (input.orchestrator) {
    messages.push({
      id: crypto.randomUUID(),
      from: "orchestrator",
      to: "broadcast",
      kind: "pipeline_status",
      payloadSummary: `Progress ${input.orchestrator.progressPercent}% · resume ${input.orchestrator.recoveryPoint.resumeFrom ?? "none"}`,
      at: input.orchestrator.updatedAt,
    });
  }

  if (messages.length === 0) {
    messages.push({
      id: crypto.randomUUID(),
      from: "orchestrator",
      to: "broadcast",
      kind: "awaiting_packages",
      payloadSummary: "No worker packages published yet",
      at: now,
    });
  }

  return messages;
}
