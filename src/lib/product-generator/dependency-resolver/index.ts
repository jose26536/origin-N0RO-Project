import type {
  ExecutionGraphEdge,
  ExecutionGraphNode,
  GeneratorDefinition,
  GeneratorId,
  ParallelExecutionGroup,
} from "../types";

export function buildGeneratorDependencyGraph(
  registry: GeneratorDefinition[],
): {
  nodes: ExecutionGraphNode[];
  edges: ExecutionGraphEdge[];
} {
  const enabled = registry.filter((g) => g.status !== "disabled");
  const ids = new Set(enabled.map((g) => g.id));
  const nodes: ExecutionGraphNode[] = enabled.map((g) => ({
    id: g.id,
    dependsOn: g.dependencies.filter((d) => ids.has(d)),
  }));
  const edges: ExecutionGraphEdge[] = [];
  let i = 1;
  for (const node of nodes) {
    for (const dep of node.dependsOn) {
      edges.push({
        id: `GX-${String(i).padStart(3, "0")}`,
        from: dep,
        to: node.id,
      });
      i += 1;
    }
  }
  return { nodes, edges };
}

export function topologicalSort(nodes: ExecutionGraphNode[]): GeneratorId[] {
  const indeg = new Map<GeneratorId, number>();
  const adj = new Map<GeneratorId, GeneratorId[]>();
  for (const n of nodes) {
    indeg.set(n.id, n.dependsOn.length);
    for (const dep of n.dependsOn) {
      const list = adj.get(dep) ?? [];
      list.push(n.id);
      adj.set(dep, list);
    }
  }
  const queue = nodes
    .filter((n) => (indeg.get(n.id) ?? 0) === 0)
    .map((n) => n.id)
    .sort();
  const order: GeneratorId[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of (adj.get(id) ?? []).slice().sort()) {
      const d = (indeg.get(next) ?? 1) - 1;
      indeg.set(next, d);
      if (d === 0) queue.push(next);
    }
    queue.sort();
  }
  if (order.length !== nodes.length) {
    throw new Error("Generator dependency graph contains a cycle.");
  }
  return order;
}

export function detectGeneratorCycles(
  nodes: ExecutionGraphNode[],
): GeneratorId[][] {
  const adj = new Map<GeneratorId, GeneratorId[]>(
    nodes.map((n) => [n.id, [...n.dependsOn]]),
  );
  const cycles: GeneratorId[][] = [];
  const visiting = new Set<GeneratorId>();
  const visited = new Set<GeneratorId>();
  const stack: GeneratorId[] = [];

  const dfs = (id: GeneratorId) => {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      if (start >= 0) cycles.push([...stack.slice(start), id]);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    stack.push(id);
    for (const dep of adj.get(id) ?? []) dfs(dep);
    stack.pop();
    visiting.delete(id);
    visited.add(id);
  };

  for (const n of nodes) dfs(n.id);
  return cycles;
}

export function findMissingDependencies(
  registry: GeneratorDefinition[],
): string[] {
  const ids = new Set(registry.map((g) => g.id));
  const missing: string[] = [];
  for (const g of registry) {
    for (const dep of g.dependencies) {
      if (!ids.has(dep)) missing.push(`${g.id} → ${dep}`);
    }
  }
  return missing;
}

export function buildParallelGroups(
  nodes: ExecutionGraphNode[],
): ParallelExecutionGroup[] {
  const depth = new Map<GeneratorId, number>();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depthOf = (id: GeneratorId, seen: Set<GeneratorId>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = byId.get(id);
    if (!node || node.dependsOn.length === 0) {
      depth.set(id, 0);
      return 0;
    }
    const d =
      1 +
      Math.max(...node.dependsOn.map((dep) => depthOf(dep, new Set(seen))));
    depth.set(id, d);
    return d;
  };
  for (const n of nodes) depthOf(n.id, new Set());

  const buckets = new Map<number, GeneratorId[]>();
  for (const [id, d] of depth) {
    const list = buckets.get(d) ?? [];
    list.push(id);
    buckets.set(d, list);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, generators], i) => ({
      id: `GG-${String(i + 1).padStart(3, "0")}`,
      generators: generators.sort(),
    }));
}

export function computeCriticalPath(nodes: ExecutionGraphNode[]): GeneratorId[] {
  const depth = new Map<GeneratorId, number>();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depthOf = (id: GeneratorId, seen: Set<GeneratorId>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = byId.get(id);
    if (!node || node.dependsOn.length === 0) {
      depth.set(id, 0);
      return 0;
    }
    const d =
      1 +
      Math.max(...node.dependsOn.map((dep) => depthOf(dep, new Set(seen))));
    depth.set(id, d);
    return d;
  };
  for (const n of nodes) depthOf(n.id, new Set());

  let tip = nodes[0]?.id;
  let max = -1;
  for (const [id, d] of depth) {
    if (d > max) {
      max = d;
      tip = id;
    }
  }
  const path: GeneratorId[] = [];
  let current: GeneratorId | undefined = tip;
  while (current) {
    path.unshift(current);
    const node = byId.get(current);
    if (!node || node.dependsOn.length === 0) break;
    current = node.dependsOn
      .slice()
      .sort((a, b) => (depth.get(b) ?? 0) - (depth.get(a) ?? 0))[0];
  }
  return path;
}
