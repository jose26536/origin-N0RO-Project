import type { CursorPackagePayload } from "@/lib/cursor-package";
import type {
  AgentPipelineStep,
  FactoryWorker,
  LiveSprintProgress,
  WorkspaceState,
} from "../types";

/** Multi-agent workspace: Cursor → Claude → QA → GitHub inside one runtime. */
export function buildAgentPipeline(input: {
  cursorPackage: CursorPackagePayload;
  state: WorkspaceState;
  liveSprints: LiveSprintProgress[];
  workers: FactoryWorker[];
  now: string;
}): AgentPipelineStep[] {
  const sprintId = input.state.currentSprintId ?? "none";
  const steps: AgentPipelineStep[] = [
    {
      id: "pipe-cursor",
      workerId: "cursor",
      sprintId,
      status: "active",
      detail: `Execute sprint tasks within approved workspace paths only`,
      startedAt: input.now,
      finishedAt: null,
    },
    {
      id: "pipe-claude",
      workerId: "claude",
      sprintId,
      status: input.workers.find((w) => w.id === "claude")?.status ?? "idle",
      detail: `Review Cursor output against PROJECT_RULES and architecture rules`,
      startedAt: input.now,
      finishedAt: null,
    },
    {
      id: "pipe-qa",
      workerId: "qa",
      sprintId,
      status: "idle",
      detail: `Validate acceptance + verification pack for ${sprintId}`,
      startedAt: input.now,
      finishedAt: null,
    },
    {
      id: "pipe-github",
      workerId: "github",
      sprintId,
      status: "idle",
      detail: `Handoff only after live validation PASS and QA approval`,
      startedAt: input.now,
      finishedAt: null,
    },
  ];

  const doneSprints = input.liveSprints.filter((s) => s.status === "done");
  for (const s of doneSprints.slice(-3)) {
    steps.push({
      id: `pipe-done-${s.sprintId}`,
      workerId: "cursor",
      sprintId: s.sprintId,
      status: "done",
      detail: `${s.sprintName} completed — pipeline cleared for auto-next`,
      startedAt: input.now,
      finishedAt: input.now,
    });
  }

  return steps;
}
