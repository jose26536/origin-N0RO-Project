import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { TimelineEvent } from "../types";

export function buildTimeline(input: {
  cursor: CursorPackagePayload | null;
  claude: ClaudePackagePayload | null;
  github: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  const pushHistory = (
    actor: TimelineEvent["actor"],
    history: Array<{ id: string; action: string; note: string; createdAt: string }>,
  ) => {
    for (const h of history.slice(-20)) {
      events.push({
        id: h.id,
        at: h.createdAt,
        actor,
        action: h.action,
        detail: h.note,
      });
    }
  };

  if (input.cursor) pushHistory("cursor", input.cursor.history);
  if (input.claude) pushHistory("claude", input.claude.history);
  if (input.github) pushHistory("github", input.github.history);
  if (input.orchestrator) {
    pushHistory("orchestrator", input.orchestrator.history);
    for (const cp of input.orchestrator.checkpoints) {
      if (!cp.finishedAt && !cp.startedAt) continue;
      events.push({
        id: crypto.randomUUID(),
        at: cp.finishedAt ?? cp.startedAt ?? new Date().toISOString(),
        actor: "orchestrator",
        action: cp.status,
        detail: `${cp.packageId}: ${cp.log[0] ?? cp.error ?? cp.status}`,
      });
    }
  }

  return events.sort((a, b) => a.at.localeCompare(b.at)).slice(-60);
}
