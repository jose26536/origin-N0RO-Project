import type {
  BuildPackageId,
  DependencyMatrixRow,
  ExecutionEdge,
  ExecutionNode,
  ParallelGroup,
} from "./types";

/** Fixed orchestration topology — roles only, no technology choices. */
export const PACKAGE_DEPENDENCIES: Record<BuildPackageId, BuildPackageId[]> = {
  Database: [],
  Backend: ["Database"],
  Authentication: ["Backend"],
  API: ["Backend", "Database"],
  Frontend: ["API", "Authentication"],
  "Security Hardening": ["Backend", "API"],
  Performance: ["Backend", "Database", "API"],
  Testing: ["API", "Frontend"],
  Monitoring: ["Backend"],
  Documentation: [],
  Deployment: ["Testing", "Security Hardening", "Performance"],
};

export function buildExecutionGraph(): {
  nodes: ExecutionNode[];
  edges: ExecutionEdge[];
} {
  const nodes: ExecutionNode[] = (
    Object.keys(PACKAGE_DEPENDENCIES) as BuildPackageId[]
  ).map((id) => ({
    id,
    label: id,
    dependsOn: [...PACKAGE_DEPENDENCIES[id]],
  }));

  const edges: ExecutionEdge[] = [];
  let i = 1;
  for (const node of nodes) {
    for (const dep of node.dependsOn) {
      edges.push({
        id: `EG-${String(i).padStart(3, "0")}`,
        from: dep,
        to: node.id,
      });
      i += 1;
    }
  }
  return { nodes, edges };
}

export function buildDependencyMatrix(
  nodes: ExecutionNode[],
): DependencyMatrixRow[] {
  const dependents = new Map<BuildPackageId, BuildPackageId[]>();
  for (const node of nodes) {
    for (const dep of node.dependsOn) {
      const list = dependents.get(dep) ?? [];
      list.push(node.id);
      dependents.set(dep, list);
    }
  }

  const depth = computeDepths(nodes);
  return nodes.map((node) => {
    const parallelWith = nodes
      .filter(
        (other) =>
          other.id !== node.id &&
          depth.get(other.id) === depth.get(node.id) &&
          !node.dependsOn.includes(other.id) &&
          !other.dependsOn.includes(node.id),
      )
      .map((o) => o.id);
    return {
      packageId: node.id,
      dependsOn: [...node.dependsOn],
      requiredBefore: [...(dependents.get(node.id) ?? [])],
      parallelWith,
      blockedBy: [...node.dependsOn],
    };
  });
}

export function computeCriticalPath(nodes: ExecutionNode[]): BuildPackageId[] {
  const depth = computeDepths(nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let tip = nodes[0]?.id;
  let max = -1;
  for (const [id, d] of depth) {
    if (d > max) {
      max = d;
      tip = id;
    }
  }
  const path: BuildPackageId[] = [];
  let current: BuildPackageId | undefined = tip;
  while (current) {
    path.unshift(current);
    const node = byId.get(current);
    if (!node || node.dependsOn.length === 0) break;
    // Prefer the deepest dependency for the critical chain
    current = node.dependsOn
      .slice()
      .sort((a, b) => (depth.get(b) ?? 0) - (depth.get(a) ?? 0))[0];
  }
  return path;
}

export function buildParallelGroups(
  nodes: ExecutionNode[],
): ParallelGroup[] {
  const depth = computeDepths(nodes);
  const buckets = new Map<number, BuildPackageId[]>();
  for (const node of nodes) {
    const d = depth.get(node.id) ?? 0;
    const list = buckets.get(d) ?? [];
    list.push(node.id);
    buckets.set(d, list);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, packages], index) => ({
      id: `PG-${String(index + 1).padStart(3, "0")}`,
      label: `Group ${String.fromCharCode(65 + index)} · depth ${d}`,
      packages: packages.sort(),
    }));
}

export function detectCircularPackages(
  nodes: ExecutionNode[],
): BuildPackageId[][] {
  const adj = new Map<BuildPackageId, BuildPackageId[]>();
  for (const n of nodes) adj.set(n.id, [...n.dependsOn]);
  const cycles: BuildPackageId[][] = [];
  const visiting = new Set<BuildPackageId>();
  const visited = new Set<BuildPackageId>();
  const stack: BuildPackageId[] = [];

  const dfs = (id: BuildPackageId) => {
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

function computeDepths(nodes: ExecutionNode[]): Map<BuildPackageId, number> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const memo = new Map<BuildPackageId, number>();
  const depthOf = (id: BuildPackageId, seen: Set<BuildPackageId>): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = byId.get(id);
    if (!node || node.dependsOn.length === 0) {
      memo.set(id, 0);
      return 0;
    }
    const d =
      1 +
      Math.max(...node.dependsOn.map((dep) => depthOf(dep, new Set(seen))));
    memo.set(id, d);
    return d;
  };
  for (const n of nodes) depthOf(n.id, new Set());
  return memo;
}
