import type {
  AgentMessage,
  AgentMessageType,
  ExecWorkerId,
  ExecutionOsInputs,
} from "../types";

/** Structured agent communication bus — every message stored and searchable. */
export function buildAgentBus(input: ExecutionOsInputs): AgentMessage[] {
  const messages: AgentMessage[] = [];
  const cursor = input.cursorPackage;
  const claude = input.claudePackage;
  const github = input.githubPackage;
  const orch = input.orchestrator;
  const sprint = currentSprint(cursor);

  if (cursor) {
    messages.push(
      msg({
        from: "cursor",
        to: "claude",
        type: "Review Request",
        payload: sprint
          ? `${sprint.name} finished. Backend ready. Request Claude review.`
          : `Cursor workspace ready (${cursor.sprints.length} sprints). Request Claude review.`,
        sprintId: sprint?.id ?? cursor.recovery.currentSprintId,
        sprintName: sprint?.name ?? null,
        at: cursor.updatedAt,
      }),
    );
  }

  if (claude) {
    const issues = claude.reviews.reduce((n, r) => n + r.findings.length, 0);
    messages.push(
      msg({
        from: "claude",
        to: "cursor",
        type: "Review Complete",
        payload: `Review completed. ${issues} issue(s) found. Assign back to Cursor.`,
        sprintId: sprint?.id ?? null,
        sprintName: sprint?.name ?? null,
        at: claude.updatedAt,
      }),
    );

    if (claude.productionReadiness.blockers.length > 0) {
      const blocker = claude.productionReadiness.blockers[0]!;
      messages.push(
        msg({
          from: "qa",
          to: "cursor",
          type: "Failure",
          payload: blocker,
          sprintId: sprint?.id ?? null,
          sprintName: sprint?.name ?? null,
          at: claude.updatedAt,
        }),
      );
    } else if (cursor) {
      messages.push(
        msg({
          from: "cursor",
          to: "qa",
          type: "Notify",
          payload: "Fixing complete. Request QA.",
          sprintId: sprint?.id ?? null,
          sprintName: sprint?.name ?? null,
          at: cursor.updatedAt,
        }),
      );
      messages.push(
        msg({
          from: "qa",
          to: "github",
          type: "Approved",
          payload: "All tests passed. Notify GitHub.",
          sprintId: sprint?.id ?? null,
          sprintName: sprint?.name ?? null,
          at: claude.updatedAt,
        }),
      );
    }

    if (
      /security/i.test(
        claude.reviews.map((r) => r.title + r.risks.join(" ")).join(" "),
      )
    ) {
      messages.push(
        msg({
          from: "supervisor",
          to: "security",
          type: "Delegate",
          payload: "Security findings detected — auto-delegate to Security Worker.",
          sprintId: sprint?.id ?? null,
          sprintName: sprint?.name ?? null,
          at: claude.updatedAt,
        }),
      );
    }
  }

  if (github && claude && claude.productionReadiness.blockers.length === 0) {
    messages.push(
      msg({
        from: "github",
        to: "broadcast",
        type: "Notify",
        payload: "Ready. Open Release Candidate.",
        sprintId: sprint?.id ?? null,
        sprintName: sprint?.name ?? null,
        at: github.updatedAt,
      }),
    );
    messages.push(
      msg({
        from: "claude",
        to: "github",
        type: "Approved",
        payload: "Principal review approved for collaboration workspace.",
        sprintId: sprint?.id ?? null,
        sprintName: sprint?.name ?? null,
        at: claude.updatedAt,
      }),
    );
  }

  if (orch?.failures.length) {
    for (const f of orch.failures.slice(0, 5)) {
      messages.push(
        msg({
          from: "supervisor",
          to: mapPackageWorker(f.packageId),
          type: "Recover",
          payload: f.message,
          sprintId: sprint?.id ?? null,
          sprintName: sprint?.name ?? null,
          at: f.createdAt,
        }),
      );
    }
  }

  if (cursor?.recovery.remainingTaskIds.length && orch?.recoveryPoint.resumeFrom) {
    messages.push(
      msg({
        from: "supervisor",
        to: "cursor",
        type: "Resume",
        payload: `Resume from checkpoint ${orch.recoveryPoint.resumeFrom} without full pipeline restart.`,
        sprintId: cursor.recovery.currentSprintId,
        sprintName: sprint?.name ?? null,
        at: orch.updatedAt,
      }),
    );
  }

  // Advance chain when pipeline healthy
  if (
    cursor &&
    claude &&
    github &&
    claude.productionReadiness.blockers.length === 0
  ) {
    messages.push(
      msg({
        from: "supervisor",
        to: "broadcast",
        type: "Advance",
        payload: "Completed work advanced — sprint ready to close.",
        sprintId: sprint?.id ?? null,
        sprintName: sprint?.name ?? null,
        at: github.updatedAt,
      }),
    );
  }

  if (messages.length === 0) {
    messages.push(
      msg({
        from: "supervisor",
        to: "broadcast",
        type: "Block",
        payload: "Awaiting worker packages before autonomous collaboration.",
        sprintId: null,
        sprintName: null,
        at: new Date().toISOString(),
      }),
    );
  }

  return messages.sort((a, b) => a.at.localeCompare(b.at));
}

export function searchMessages(
  messages: AgentMessage[],
  query: string,
): AgentMessage[] {
  const q = query.trim().toLowerCase();
  if (!q) return messages;
  return messages.filter((m) => m.searchableText.toLowerCase().includes(q));
}

function currentSprint(cursor: ExecutionOsInputs["cursorPackage"]) {
  if (!cursor) return null;
  const id = cursor.recovery.currentSprintId;
  return cursor.sprints.find((s) => s.id === id) ?? cursor.sprints[0] ?? null;
}

function mapPackageWorker(packageId: string): ExecWorkerId {
  if (packageId === "claude") return "claude";
  if (packageId === "github") return "github";
  if (packageId === "qa") return "qa";
  return "cursor";
}

function msg(input: {
  from: ExecWorkerId;
  to: ExecWorkerId | "broadcast";
  type: AgentMessageType;
  payload: string;
  sprintId: string | null;
  sprintName: string | null;
  at: string;
  correlatedDecisionId?: string | null;
}): AgentMessage {
  return {
    id: crypto.randomUUID(),
    from: input.from,
    to: input.to,
    type: input.type,
    payload: input.payload,
    sprintId: input.sprintId,
    sprintName: input.sprintName,
    searchableText: `${input.from} ${input.to} ${input.type} ${input.payload} ${input.sprintName ?? ""}`,
    at: input.at,
    correlatedDecisionId: input.correlatedDecisionId ?? null,
  };
}
