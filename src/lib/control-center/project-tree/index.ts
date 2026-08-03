import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { SprintMonitorEntry, LiveTreeNode } from "../types";

export function buildLiveProjectTree(input: {
  projectSpecification: ProjectAssemblyPayload;
  sprints: SprintMonitorEntry[];
}): LiveTreeNode[] {
  const modules = input.projectSpecification.specification.modules;
  return modules.map((m) => {
    const related = input.sprints.filter((s) =>
      // moduleIds live on cursor sprints; match by layer as proxy when ids differ
      s.layer === m.layer || s.name.toLowerCase().includes(m.name.toLowerCase().split(" ")[0] ?? ""),
    );
    const primary = related[0];
    const status = primary?.status ?? "pending";
    const treeStatus =
      status === "completed"
        ? "completed"
        : status === "running"
          ? "working"
          : status === "blocked"
            ? "blocked"
            : status === "waiting"
              ? "waiting"
              : "pending";

    return {
      id: m.id,
      name: m.name,
      layer: m.layer,
      status: treeStatus,
      percent: primary?.percent ?? 0,
      children: m.dependencies,
    };
  });
}
