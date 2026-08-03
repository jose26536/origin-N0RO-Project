import type { GlobalMemoryStore, KnowledgeEdge, KnowledgeNode } from "../types";

export function emptyMemoryStore(): GlobalMemoryStore {
  return {
    version: 0,
    nodes: [],
    edges: [],
    updatedAt: new Date().toISOString(),
  };
}

/** Merge project ingest into global memory — upsert by node/edge id. */
export function mergeIntoMemory(
  store: GlobalMemoryStore,
  incoming: { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] },
): GlobalMemoryStore {
  const nodeMap = new Map(store.nodes.map((n) => [n.id, n]));
  for (const n of incoming.nodes) {
    const prev = nodeMap.get(n.id);
    nodeMap.set(n.id, prev ? { ...prev, ...n, createdAt: prev.createdAt } : n);
  }

  const edgeMap = new Map(store.edges.map((e) => [e.id, e]));
  for (const e of incoming.edges) {
    edgeMap.set(e.id, e);
  }

  return {
    version: store.version + 1,
    nodes: [...nodeMap.values()],
    edges: [...edgeMap.values()],
    updatedAt: new Date().toISOString(),
  };
}

export function projectCount(store: GlobalMemoryStore): number {
  return new Set(
    store.nodes.filter((n) => n.kind === "project").map((n) => n.projectId),
  ).size;
}
