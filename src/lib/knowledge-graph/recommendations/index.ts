import type {
  ArchitectureInsight,
  DetectedPattern,
  DuplicateCandidate,
  ExperienceHint,
  GlobalMemoryStore,
  KnowledgeInsight,
  KnowledgeNode,
} from "../types";

export function buildArchitectureLibrary(
  patterns: DetectedPattern[],
): ArchitectureInsight[] {
  return patterns
    .filter((p) => p.category === "Architecture")
    .map((p) => ({
      id: p.id,
      pattern: p.name,
      projectCount: p.projectIds.length,
      successRate: p.successRate,
      recommendation:
        p.projectIds.length >= 2
          ? `Previous ${p.projectIds.length} projects used ${p.name}. ~${p.successRate}% success signal. Recommend reuse.`
          : p.recommendation,
    }));
}

export function buildDecisionLibrary(store: GlobalMemoryStore): KnowledgeNode[] {
  return store.nodes
    .filter((n) => n.kind === "architecture_decision" || n.kind === "claude_review")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 80);
}

export function buildExperienceHints(input: {
  store: GlobalMemoryStore;
  currentProjectId: string;
  currentSprintName: string | null;
}): ExperienceHint[] {
  const mistakes = input.store.nodes.filter(
    (n) => n.kind === "cursor_mistake" || n.kind === "qa_rejection",
  );
  const hints: ExperienceHint[] = [];

  for (const m of mistakes.slice(0, 30)) {
    const missingRepo = /repository|repo layer|missing/i.test(m.label);
    hints.push({
      id: `exp:${m.id}`,
      sprintContext: input.currentSprintName,
      pastFailure: m.label,
      prevention: missingRepo
        ? "Ensure Repository / persistence boundary exists before implementing domain services"
        : "Review prior failure note before starting this sprint",
      sourceProjectId: m.projectId,
      severity: missingRepo ? "high" : "medium",
    });
  }

  // Prefer hints from other projects when available
  return hints.sort((a, b) => {
    const aOther = a.sourceProjectId !== input.currentProjectId ? 1 : 0;
    const bOther = b.sourceProjectId !== input.currentProjectId ? 1 : 0;
    return bOther - aOther;
  });
}

export function buildInsights(input: {
  patterns: DetectedPattern[];
  duplicates: DuplicateCandidate[];
  architecture: ArchitectureInsight[];
}): KnowledgeInsight[] {
  const insights: KnowledgeInsight[] = [];

  for (const a of input.architecture.slice(0, 5)) {
    insights.push({
      id: `ins-${a.id}`,
      title: `Reuse ${a.pattern}?`,
      detail: a.recommendation,
      kind: "learning",
    });
  }

  for (const d of input.duplicates.slice(0, 5)) {
    insights.push({
      id: `ins-${d.id}`,
      title: d.suggestion,
      detail: `${d.moduleLabel} · ${d.similarity}% similar to ${d.matchProjectName}`,
      kind: "duplicate",
    });
  }

  for (const p of input.patterns.filter((x) => x.category === "Module").slice(0, 5)) {
    insights.push({
      id: `ins-${p.id}`,
      title: p.name,
      detail: p.recommendation,
      kind: "pattern",
    });
  }

  return insights;
}
