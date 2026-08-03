import type {
  DependencyEdge,
  DiscoveredModule,
} from "../types";

/** Deterministic live dependency graph from discovered modules. */
export function buildDependencyGraph(modules: DiscoveredModule[]): {
  nodes: Array<{ id: string; label: string; layer: string }>;
  edges: DependencyEdge[];
  mermaid: string;
} {
  const nodes = modules.map((m) => ({
    id: m.id,
    label: m.name,
    layer: m.layer,
  }));

  const idSet = new Set(modules.map((m) => m.id));
  const edges: DependencyEdge[] = [];

  for (const m of modules) {
    for (const dep of m.dependencies) {
      const to = idSet.has(dep)
        ? dep
        : modules.find((x) => x.sourceId === dep)?.id;
      if (!to) continue;
      edges.push({
        id: `${m.id}->${to}`,
        from: m.id,
        to,
        reason: "module dependency from approved specification/packages",
      });
    }
  }

  // Layer pipeline edges for readability when explicit deps sparse
  const layerOrder = ["database", "backend", "api", "frontend", "qa"] as const;
  for (let i = 0; i < layerOrder.length - 1; i++) {
    const fromLayer = layerOrder[i]!;
    const toLayer = layerOrder[i + 1]!;
    const from = modules.find((m) => m.layer === fromLayer);
    const to = modules.find((m) => m.layer === toLayer);
    if (from && to) {
      edges.push({
        id: `layer-${fromLayer}-${toLayer}`,
        from: from.id,
        to: to.id,
        reason: "layer pipeline",
      });
    }
  }

  const mermaid = [
    "flowchart TB",
    ...nodes.slice(0, 50).map((n) => `  ${safe(n.id)}["${esc(n.label)}"]`),
    ...edges.slice(0, 80).map((e) => `  ${safe(e.from)} --> ${safe(e.to)}`),
  ].join("\n");

  return { nodes, edges, mermaid };
}

/** Modules affected by a change set (changed + transitive dependents). */
export function affectedModules(input: {
  modules: DiscoveredModule[];
  edges: DependencyEdge[];
  changedModuleIds: string[];
}): string[] {
  const dependents = new Map<string, string[]>();
  for (const e of input.edges) {
    // edge from → to means from depends on to; changing `to` affects `from`
    const list = dependents.get(e.to) ?? [];
    list.push(e.from);
    dependents.set(e.to, list);
  }

  const affected = new Set(input.changedModuleIds);
  const queue = [...input.changedModuleIds];
  while (queue.length) {
    const id = queue.shift()!;
    for (const d of dependents.get(id) ?? []) {
      if (affected.has(d)) continue;
      affected.add(d);
      queue.push(d);
    }
  }
  return [...affected];
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function esc(s: string): string {
  return s.replace(/"/g, "'");
}
