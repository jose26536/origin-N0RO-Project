import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { AiWorker, WorkerStatus } from "../types";

export function buildAiWorkers(input: {
  projectSpecification: ProjectAssemblyPayload;
  cursor: CursorPackagePayload | null;
  claude: ClaudePackagePayload | null;
  github: GitHubPackagePayload | null;
  orchestrator: OrchestratorPayload | null;
}): AiWorker[] {
  const specVersion = input.projectSpecification.version;
  const orch = input.orchestrator;

  const cursorCp = orch?.checkpoints.find((c) => c.packageId === "cursor");
  const claudeCp = orch?.checkpoints.find((c) => c.packageId === "claude");
  const githubCp = orch?.checkpoints.find((c) => c.packageId === "github");
  const qaCp = orch?.checkpoints.find((c) => c.packageId === "qa");

  return [
    worker({
      id: "cursor",
      name: "Cursor",
      packageVersion: input.cursor?.version ?? null,
      packageStatus: input.cursor?.status ?? null,
      outdated:
        !!input.cursor &&
        input.cursor.projectSpecificationVersion !== specVersion,
      orchStatus: cursorCp?.status,
      currentTask: input.cursor?.recovery.currentSprintId
        ? `Sprint ${input.cursor.recovery.currentSprintId}`
        : null,
      idleFallback: !input.cursor,
      finishedWhen: input.cursor?.recovery.remainingTaskIds.length === 0,
      gateOk: Boolean(input.cursor),
      gateReason: !input.cursor
        ? "Cursor Package missing"
        : input.cursor.projectSpecificationVersion !== specVersion
          ? "Cursor Package outdated vs Project Specification"
          : "Cursor can continue from recovery state",
    }),
    worker({
      id: "claude",
      name: "Claude",
      packageVersion: input.claude?.version ?? null,
      packageStatus: input.claude?.status ?? null,
      outdated:
        !!input.claude &&
        input.claude.projectSpecificationVersion !== specVersion,
      orchStatus: claudeCp?.status,
      currentTask: input.claude
        ? `Reviews (${input.claude.reviews.length})`
        : null,
      idleFallback: !input.claude,
      finishedWhen: input.claude?.status === "completed" || input.claude?.status === "approved",
      gateOk:
        Boolean(input.cursor) &&
        Boolean(input.claude) &&
        input.claude?.projectSpecificationVersion === specVersion,
      gateReason: !input.claude
        ? "Claude Package missing — cannot review yet"
        : input.claude.projectSpecificationVersion !== specVersion
          ? "Claude Package outdated"
          : "Claude can review against Project Specification",
    }),
    worker({
      id: "github",
      name: "GitHub",
      packageVersion: input.github?.version ?? null,
      packageStatus: input.github?.status ?? null,
      outdated:
        !!input.github &&
        input.github.projectSpecificationVersion !== specVersion,
      orchStatus: githubCp?.status,
      currentTask: input.github
        ? `${input.github.milestones.length} milestones ready`
        : null,
      idleFallback: !input.github,
      finishedWhen:
        input.github?.status === "completed" ||
        input.github?.status === "approved",
      gateOk:
        Boolean(input.github) &&
        Boolean(input.claude) &&
        (input.claude?.productionReadiness.blockers.length ?? 1) === 0,
      gateReason: !input.github
        ? "GitHub Package missing"
        : (input.claude?.productionReadiness.blockers.length ?? 0) > 0
          ? "Claude production blockers remain — hold PR"
          : "GitHub can prepare PR from collaboration workspace",
    }),
    worker({
      id: "qa",
      name: "QA",
      packageVersion: null,
      packageStatus: qaCp?.status ?? null,
      outdated: false,
      orchStatus: qaCp?.status,
      currentTask: qaCp?.log[0] ?? null,
      idleFallback: !qaCp,
      finishedWhen: qaCp?.status === "completed" || qaCp?.status === "skipped",
      gateOk: qaCp?.status === "completed" || qaCp?.status === "skipped",
      gateReason:
        !qaCp
          ? "QA not yet orchestrated"
          : qaCp.status === "failed"
            ? "QA failed — Cursor must fix"
            : "QA gate evaluated from orchestrator",
    }),
  ];
}

function worker(input: {
  id: AiWorker["id"];
  name: string;
  packageVersion: number | null;
  packageStatus: string | null;
  outdated: boolean;
  orchStatus: string | undefined;
  currentTask: string | null;
  idleFallback: boolean;
  finishedWhen: boolean | undefined;
  gateOk: boolean;
  gateReason: string;
}): AiWorker {
  let status: WorkerStatus = "idle";
  if (input.outdated) status = "blocked";
  else if (input.orchStatus === "failed") status = "blocked";
  else if (input.orchStatus === "waiting") status = "waiting";
  else if (input.orchStatus === "running") status = "working";
  else if (input.orchStatus === "completed" || input.orchStatus === "skipped")
    status = "finished";
  else if (input.finishedWhen) status = "finished";
  else if (input.idleFallback) status = "idle";
  else if (input.currentTask) status = "working";

  return {
    id: input.id,
    name: input.name,
    status,
    currentTask: input.currentTask,
    packageVersion: input.packageVersion,
    packageStatus: input.packageStatus,
    outdated: input.outdated,
    canAct: input.gateOk && !input.outdated && status !== "blocked",
    gateReason: input.gateReason,
  };
}
