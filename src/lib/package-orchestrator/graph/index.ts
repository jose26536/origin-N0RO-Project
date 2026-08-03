import type { OrchestratorPackageId, PackageDefinition } from "../types";
import type { ExecutionWave } from "../types";

export function buildExecutionGraph(packages: PackageDefinition[]): {
  nodes: OrchestratorPackageId[];
  edges: Array<{ from: OrchestratorPackageId; to: OrchestratorPackageId }>;
  cycles: string[][];
  waves: ExecutionWave[];
} {
  const ids = new Set(packages.map((p) => p.id));
  const edges: Array<{ from: OrchestratorPackageId; to: OrchestratorPackageId }> =
    [];

  for (const pkg of packages) {
    for (const dep of pkg.dependsOn) {
      if (!ids.has(dep)) {
        // missing dep recorded as edge to unknown — cycle detector ignores unknown
        continue;
      }
      edges.push({ from: pkg.id, to: dep });
    }
  }

  const cycles = detectCycles(
    packages.map((p) => p.id),
    edges,
  );
  const waves = buildWaves(packages, edges);

  return {
    nodes: packages.map((p) => p.id),
    edges,
    cycles,
    waves,
  };
}

function detectCycles(
  nodes: OrchestratorPackageId[],
  edges: Array<{ from: OrchestratorPackageId; to: OrchestratorPackageId }>,
): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) adj.get(e.from)?.push(e.to);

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

  for (const n of nodes) dfs(n);
  return cycles;
}

/** Kahn waves — packages with no unmet deps run together. */
function buildWaves(
  packages: PackageDefinition[],
  edges: Array<{ from: OrchestratorPackageId; to: OrchestratorPackageId }>,
): ExecutionWave[] {
  const indeg = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const p of packages) {
    indeg.set(p.id, 0);
    children.set(p.id, []);
  }
  // edge from → to means from depends on to, so to must complete first
  for (const e of edges) {
    if (!indeg.has(e.from) || !indeg.has(e.to)) continue;
    indeg.set(e.from, (indeg.get(e.from) ?? 0) + 1);
    children.get(e.to)?.push(e.from);
  }

  const waves: ExecutionWave[] = [];
  const remaining = new Set(packages.map((p) => p.id));
  let order = 0;

  while (remaining.size) {
    const ready = [...remaining].filter((id) => (indeg.get(id) ?? 0) === 0);
    if (ready.length === 0) {
      // cycle — dump rest as failed wave
      waves.push({
        id: `WAVE-${++order}`,
        order,
        packageIds: [...remaining] as OrchestratorPackageId[],
      });
      break;
    }
    // Respect canRunInParallel: if any ready package cannot parallel, split singles
    const parallelizable = ready.filter((id) => {
      const def = packages.find((p) => p.id === id);
      return def?.canRunInParallel !== false || ready.length === 1;
    });
    const waveIds =
      ready.length > 1 &&
      ready.every((id) => packages.find((p) => p.id === id)?.canRunInParallel)
        ? ready
        : ready.length > 1
          ? [ready.sort()[0]!]
          : ready;

    const ids = (waveIds.length ? waveIds : parallelizable).sort() as OrchestratorPackageId[];
    waves.push({ id: `WAVE-${++order}`, order, packageIds: ids });
    for (const id of ids) {
      remaining.delete(id);
      for (const child of children.get(id) ?? []) {
        indeg.set(child, (indeg.get(child) ?? 1) - 1);
      }
    }
  }

  return waves;
}
