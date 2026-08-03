import type {
  AssembledModule,
  AssemblyDependencyEdge,
} from "../types";

export function buildAssemblyDependencyGraph(modules: AssembledModule[]): {
  edges: AssemblyDependencyEdge[];
  cycles: string[][];
  mermaid: string;
} {
  const ids = new Set(modules.map((m) => m.id));
  const edges: AssemblyDependencyEdge[] = [];
  let i = 0;

  // Layer pipeline edges (deterministic package order)
  const layerOrder = ["backend", "database", "api", "frontend", "qa"] as const;
  for (let li = 0; li < layerOrder.length - 1; li++) {
    const fromLayer = layerOrder[li]!;
    const toLayer = layerOrder[li + 1]!;
    const fromMods = modules.filter((m) => m.layer === fromLayer);
    const toMods = modules.filter((m) => m.layer === toLayer);
    if (fromMods[0] && toMods[0]) {
      edges.push({
        id: `EDGE-LAYER-${++i}`,
        from: fromLayer,
        to: toLayer,
        reason: "Build package pipeline order",
      });
    }
  }

  for (const mod of modules) {
    for (const dep of mod.dependencies) {
      if (!ids.has(dep)) continue;
      edges.push({
        id: `EDGE-${++i}`,
        from: mod.id,
        to: dep,
        reason: `${mod.layer} depends on assembled module`,
      });
    }
  }

  const cycles = detectCycles(
    modules.map((m) => m.id),
    edges.filter((e) => e.from.startsWith("ASM-")),
  );

  const mermaid = [
    "flowchart TB",
    "  Backend --> Database",
    "  Database --> API",
    "  API --> Frontend",
    "  Frontend --> QA",
    ...modules.slice(0, 40).map(
      (m) => `  ${safe(m.id)}["${escape(m.name)}"]`,
    ),
  ].join("\n");

  return { edges, cycles, mermaid };
}

function detectCycles(
  nodeIds: string[],
  edges: AssemblyDependencyEdge[],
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

  for (const id of nodeIds) dfs(id);
  return cycles;
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
