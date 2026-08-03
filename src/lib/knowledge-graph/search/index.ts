import type { GlobalMemoryStore, SearchHit } from "../types";

export function searchKnowledge(
  store: GlobalMemoryStore,
  query: string,
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return store.nodes.slice(0, 30).map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.label,
      projectName: n.projectName,
      score: 1,
      snippet: n.tags.join(", "),
    }));
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const n of store.nodes) {
    const hay = `${n.label} ${n.tags.join(" ")} ${n.kind} ${n.projectName ?? ""} ${Object.values(n.metadata).join(" ")}`.toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (hay.includes(t)) score += 1;
      if (n.label.toLowerCase().includes(t)) score += 2;
    }
    if (score === 0) continue;
    hits.push({
      id: n.id,
      kind: n.kind,
      label: n.label,
      projectName: n.projectName,
      score,
      snippet: `${n.kind} · ${n.tags.slice(0, 5).join(", ")}`,
    });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 50);
}
