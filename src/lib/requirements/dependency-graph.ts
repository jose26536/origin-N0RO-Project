import type {
  FunctionalRequirement,
  NonFunctionalRequirement,
  RequirementDependencyGraph,
} from "./types";

export function buildRequirementDependencyGraph(
  functional: FunctionalRequirement[],
  nonFunctional: NonFunctionalRequirement[] = [],
): RequirementDependencyGraph {
  const nodes = [
    ...functional.map((r) => ({
      id: r.id,
      label: r.title,
      priority: r.priority,
      kind: "functional" as const,
    })),
    ...nonFunctional.map((r) => ({
      id: r.id,
      label: r.title,
      priority: "nfr" as const,
      kind: "non_functional" as const,
    })),
  ];

  const idSet = new Set(nodes.map((n) => n.id));
  const edges = functional.flatMap((r) =>
    r.dependencies
      .filter((dep) => idSet.has(dep))
      .map((dep) => ({
        id: `${dep}->${r.id}`,
        from: dep,
        to: r.id,
      })),
  );

  const cycles = detectCycles(
    nodes.map((n) => n.id),
    edges,
  );

  return { nodes, edges, cycles };
}

function detectCycles(
  nodeIds: string[],
  edges: Array<{ from: string; to: string }>,
): string[][] {
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);
  for (const e of edges) {
    adj.get(e.from)?.push(e.to);
  }

  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string) {
    visiting.add(node);
    stack.push(node);
    for (const next of adj.get(node) ?? []) {
      if (visiting.has(next)) {
        const idx = stack.indexOf(next);
        if (idx >= 0) cycles.push(stack.slice(idx).concat(next));
        continue;
      }
      if (!visited.has(next)) dfs(next);
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const id of nodeIds) {
    if (!visited.has(id)) dfs(id);
  }

  // Deduplicate cycle signatures
  const seen = new Set<string>();
  return cycles.filter((cycle) => {
    const key = cycle.slice(0, -1).sort().join(">");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
