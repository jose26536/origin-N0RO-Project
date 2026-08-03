import type { DuplicateCandidate, GlobalMemoryStore, KnowledgeNode } from "../types";

/** Find similar modules in other projects. */
export function detectDuplicates(input: {
  store: GlobalMemoryStore;
  currentProjectId: string;
}): DuplicateCandidate[] {
  const current = input.store.nodes.filter(
    (n) => n.kind === "module" && n.projectId === input.currentProjectId,
  );
  const others = input.store.nodes.filter(
    (n) => n.kind === "module" && n.projectId && n.projectId !== input.currentProjectId,
  );

  const candidates: DuplicateCandidate[] = [];

  for (const mod of current) {
    for (const other of others) {
      const similarity = moduleSimilarity(mod, other);
      if (similarity < 0.55) continue;
      candidates.push({
        id: `dup:${mod.id}:${other.id}`,
        moduleLabel: mod.label,
        currentProjectId: input.currentProjectId,
        matchProjectId: other.projectId!,
        matchProjectName: other.projectName ?? other.projectId!,
        similarity: Math.round(similarity * 100),
        matchNodeId: other.id,
        suggestion: `This module already exists in ${other.projectName ?? "another project"}. Reuse?`,
      });
    }
  }

  return candidates
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 40);
}

function moduleSimilarity(a: KnowledgeNode, b: KnowledgeNode): number {
  const aTokens = new Set(a.tags.map((t) => t.toLowerCase()));
  const bTokens = new Set(b.tags.map((t) => t.toLowerCase()));
  if (aTokens.size === 0 || bTokens.size === 0) {
    return normalize(a.label) === normalize(b.label) ? 0.9 : 0;
  }
  let inter = 0;
  for (const t of aTokens) if (bTokens.has(t)) inter++;
  const union = aTokens.size + bTokens.size - inter;
  const jaccard = union === 0 ? 0 : inter / union;
  const nameBoost = normalize(a.label) === normalize(b.label) ? 0.35 : 0;
  const layerBoost =
    a.metadata.layer && a.metadata.layer === b.metadata.layer ? 0.1 : 0;
  return Math.min(1, jaccard + nameBoost + layerBoost);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
