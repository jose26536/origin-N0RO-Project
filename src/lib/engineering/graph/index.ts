import type {
  ArchitectDefinition,
  ArchitectId,
  DependencyEdge,
} from "../types";

export function buildDependencyGraph(
  registry: ArchitectDefinition[],
): DependencyEdge[] {
  const edges: DependencyEdge[] = [];
  let i = 1;
  for (const arch of registry) {
    if (!arch.enabled) continue;
    for (const dep of arch.dependencies) {
      const target = registry.find((a) => a.id === dep);
      if (!target || !target.enabled) continue;
      edges.push({
        id: `DEP-${String(i).padStart(3, "0")}`,
        fromArchitect: dep,
        toArchitect: arch.id,
      });
      i += 1;
    }
  }
  return edges;
}

/** Detect cycles in architect dependency graph. Returns cycle paths. */
export function detectCircularDependencies(
  registry: ArchitectDefinition[],
): ArchitectId[][] {
  const adj = new Map<ArchitectId, ArchitectId[]>();
  for (const a of registry) {
    if (!a.enabled) continue;
    adj.set(
      a.id,
      a.dependencies.filter((d) =>
        registry.some((r) => r.id === d && r.enabled),
      ),
    );
  }

  const cycles: ArchitectId[][] = [];
  const visiting = new Set<ArchitectId>();
  const visited = new Set<ArchitectId>();
  const stack: ArchitectId[] = [];

  function dfs(node: ArchitectId) {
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

  for (const node of adj.keys()) {
    if (!visited.has(node)) dfs(node);
  }

  const seen = new Set<string>();
  return cycles.filter((c) => {
    const key = c.slice(0, -1).sort().join(">");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function topologicalOrder(
  registry: ArchitectDefinition[],
): ArchitectId[] {
  const enabled = registry.filter((a) => a.enabled);
  const indeg = new Map<ArchitectId, number>();
  const adj = new Map<ArchitectId, ArchitectId[]>();
  for (const a of enabled) {
    indeg.set(a.id, indeg.get(a.id) ?? 0);
    for (const dep of a.dependencies) {
      if (!enabled.some((e) => e.id === dep)) continue;
      const list = adj.get(dep) ?? [];
      list.push(a.id);
      adj.set(dep, list);
      indeg.set(a.id, (indeg.get(a.id) ?? 0) + 1);
      if (!indeg.has(dep)) indeg.set(dep, 0);
    }
  }

  const queue = [...indeg.entries()]
    .filter(([, d]) => d === 0)
    .map(([id]) => id)
    .sort();
  const order: ArchitectId[] = [];
  while (queue.length) {
    const n = queue.shift()!;
    order.push(n);
    for (const next of adj.get(n) ?? []) {
      const d = (indeg.get(next) ?? 1) - 1;
      indeg.set(next, d);
      if (d === 0) queue.push(next);
    }
    queue.sort();
  }
  return order;
}
