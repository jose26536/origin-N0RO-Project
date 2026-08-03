import type { CursorSprint, SprintDependencyEdge } from "../types";

/** Build deterministic sprint dependency graph from ordered sprints. */
export function buildSprintDependencyGraph(
  sprints: CursorSprint[],
): SprintDependencyEdge[] {
  const edges: SprintDependencyEdge[] = [];
  let i = 0;
  for (const sprint of sprints) {
    for (const dep of sprint.dependsOn) {
      edges.push({
        id: `SDEP-${++i}`,
        from: sprint.id,
        to: dep,
        reason: `${sprint.id} depends on ${dep}`,
      });
    }
    if (sprint.nextSprintId) {
      edges.push({
        id: `SDEP-${++i}`,
        from: sprint.id,
        to: sprint.nextSprintId,
        reason: `${sprint.id} unlocks ${sprint.nextSprintId}`,
      });
    }
  }
  return edges;
}

export function detectSprintCycles(
  sprints: CursorSprint[],
  edges: SprintDependencyEdge[],
): string[][] {
  const ids = new Set(sprints.map((s) => s.id));
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const e of edges) {
    // only "depends on" edges for cycle detection (from → prerequisite)
    if (e.reason.includes("depends on")) {
      adj.get(e.from)?.push(e.to);
    }
  }
  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string) {
    if (visiting.has(node)) {
      const idx = stack.indexOf(node);
      if (idx >= 0) cycles.push([...stack.slice(idx), node]);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    stack.push(node);
    for (const next of adj.get(node) ?? []) dfs(next);
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const id of ids) dfs(id);
  return cycles;
}
