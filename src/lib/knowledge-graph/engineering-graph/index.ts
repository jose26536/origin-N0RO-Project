import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type {
  EngineeringGraphEdge,
  EngineeringGraphNode,
} from "../types";

export function buildEngineeringGraph(
  projectSpecification: ProjectAssemblyPayload | null,
): {
  nodes: EngineeringGraphNode[];
  edges: EngineeringGraphEdge[];
  mermaid: string;
} {
  if (!projectSpecification) {
    return { nodes: [], edges: [], mermaid: "flowchart TB\n  Empty[No specification]" };
  }

  const modules = projectSpecification.specification.modules;
  const nodes: EngineeringGraphNode[] = modules.map((m) => ({
    id: m.id,
    label: m.name,
    layer: m.layer,
  }));

  const edges: EngineeringGraphEdge[] = [];
  for (const m of modules) {
    for (const dep of m.dependencies) {
      edges.push({
        id: `${m.id}->${dep}`,
        from: m.id,
        to: dep,
        reason: "module dependency",
      });
    }
  }

  // Also surface layer pipeline for readability
  const layerOrder = ["backend", "database", "api", "frontend", "qa"];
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
    ...nodes.slice(0, 40).map(
      (n) => `  ${safe(n.id)}["${escape(n.label)}"]`,
    ),
    ...edges.slice(0, 60).map(
      (e) => `  ${safe(e.from)} --> ${safe(e.to)}`,
    ),
  ].join("\n");

  return { nodes, edges, mermaid };
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
