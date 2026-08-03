import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type {
  ExecutionGraphEdge,
  ExecutionGraphNode,
  ExecWorkerState,
} from "../types";

/** Spec → Build Planner → Execution Graph → workers. */
export function buildExecutionGraph(input: {
  projectSpecification: ProjectAssemblyPayload;
  buildPlan: BuildPlanPayload | null;
  cursorPackage: CursorPackagePayload | null;
  workerStates: Record<string, ExecWorkerState | "pending">;
}): {
  nodes: ExecutionGraphNode[];
  edges: ExecutionGraphEdge[];
  mermaid: string;
} {
  const nodes: ExecutionGraphNode[] = [
    {
      id: "spec",
      label: "Project Specification",
      kind: "phase",
      state: "completed",
    },
    {
      id: "planner",
      label: "Build Planner",
      kind: "phase",
      state: input.buildPlan ? "completed" : "pending",
    },
    {
      id: "eos",
      label: "AI Execution OS",
      kind: "gate",
      state: "running",
    },
    {
      id: "w-cursor",
      label: "Cursor",
      kind: "worker",
      state: input.workerStates.cursor ?? "idle",
    },
    {
      id: "w-claude",
      label: "Claude",
      kind: "worker",
      state: input.workerStates.claude ?? "idle",
    },
    {
      id: "w-qa",
      label: "QA",
      kind: "worker",
      state: input.workerStates.qa ?? "idle",
    },
    {
      id: "w-github",
      label: "GitHub",
      kind: "worker",
      state: input.workerStates.github ?? "idle",
    },
    {
      id: "w-recovery",
      label: "Recovery",
      kind: "gate",
      state: input.workerStates.supervisor === "recovering" ? "recovering" : "idle",
    },
  ];

  const edges: ExecutionGraphEdge[] = [
    { id: "e1", from: "spec", to: "planner", label: "plan" },
    { id: "e2", from: "planner", to: "eos", label: "execute" },
    { id: "e3", from: "eos", to: "w-cursor", label: "delegate" },
    { id: "e4", from: "w-cursor", to: "w-claude", label: "review request" },
    { id: "e5", from: "w-claude", to: "w-qa", label: "review complete" },
    { id: "e6", from: "w-claude", to: "w-cursor", label: "assign back" },
    { id: "e7", from: "w-qa", to: "w-github", label: "approved" },
    { id: "e8", from: "w-qa", to: "w-recovery", label: "failure" },
    { id: "e9", from: "w-recovery", to: "w-cursor", label: "resume" },
  ];

  if (input.buildPlan) {
    for (const phase of input.buildPlan.phases.slice(0, 8)) {
      const id = `ph-${phase.id}`;
      nodes.push({
        id,
        label: phase.name,
        kind: "phase",
        state: "pending",
      });
      edges.push({
        id: `e-ph-${phase.id}`,
        from: "planner",
        to: id,
        label: `phase ${phase.order}`,
      });
    }
  }

  if (input.cursorPackage) {
    for (const sprint of input.cursorPackage.sprints.slice(0, 10)) {
      const id = `sp-${sprint.id}`;
      const done = sprint.tasks.every((t) => t.status === "done");
      nodes.push({
        id,
        label: sprint.name,
        kind: "sprint",
        state: done
          ? "completed"
          : sprint.id === input.cursorPackage.recovery.currentSprintId
            ? "running"
            : "pending",
      });
      edges.push({
        id: `e-sp-${sprint.id}`,
        from: "w-cursor",
        to: id,
        label: "sprint",
      });
    }
  }

  const mermaid = [
    "flowchart TB",
    ...nodes.slice(0, 40).map((n) => `  ${safe(n.id)}["${esc(n.label)}"]`),
    ...edges.slice(0, 50).map((e) => `  ${safe(e.from)} -->|${esc(e.label)}| ${safe(e.to)}`),
  ].join("\n");

  return { nodes, edges, mermaid };
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function esc(s: string): string {
  return s.replace(/"/g, "'").replace(/\|/g, "/");
}
