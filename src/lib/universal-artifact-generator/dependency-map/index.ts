import type { DependencyMap, UniversalArtifact } from "../types";

export function buildDependencyMap(
  artifacts: UniversalArtifact[],
): DependencyMap {
  const dependsOn: Record<string, string[]> = {};
  const dependedBy: Record<string, string[]> = {};
  const producedBy: Record<string, string> = {};
  const edges: DependencyMap["edges"] = [];

  for (const art of artifacts) {
    producedBy[art.id] = art.generator;
    dependsOn[art.id] = [...art.dependencies];
    dependedBy[art.id] = dependedBy[art.id] ?? [];
    for (const dep of art.dependencies) {
      dependedBy[dep] = [...(dependedBy[dep] ?? []), art.id];
      edges.push({
        id: `${art.id}->${dep}`,
        from: art.id,
        to: dep,
      });
    }
  }

  return {
    nodes: artifacts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
    })),
    edges,
    producedBy,
    dependsOn,
    dependedBy,
  };
}
