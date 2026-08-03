import type { DetectedPattern, GlobalMemoryStore } from "../types";

export function detectPatterns(store: GlobalMemoryStore): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];

  // Architecture patterns across projects
  const arch = store.nodes.filter((n) => n.kind === "architecture_decision");
  const byLabel = groupBy(arch, (n) => n.label);
  for (const [label, nodes] of byLabel) {
    const projectIds = unique(
      nodes.map((n) => n.projectId).filter((x): x is string => Boolean(x)),
    );
    const scores = nodes
      .map((n) => n.successScore)
      .filter((s): s is number => s != null);
    const successRate =
      scores.length === 0
        ? 0
        : Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    patterns.push({
      id: `pat-arch-${slug(label)}`,
      name: label,
      category: "Architecture",
      occurrences: projectIds.length,
      projectIds,
      successRate,
      constituents: [label],
      recommendation:
        projectIds.length >= 2
          ? `Seen in ${projectIds.length} projects · ~${successRate}% confidence signal — recommend reuse when domain fits`
          : `Recorded once — gather more evidence before standardizing`,
    });
  }

  // Module category co-occurrence (e.g. Payments modules often accompany Billing)
  const modules = store.nodes.filter((n) => n.kind === "module");
  const byCategory = groupBy(
    modules,
    (n) => String(n.metadata.category ?? "Other"),
  );
  for (const [category, nodes] of byCategory) {
    if (category === "Other") continue;
    const projectIds = unique(
      nodes.map((n) => n.projectId).filter((x): x is string => Boolean(x)),
    );
    const tags = unique(nodes.flatMap((n) => n.tags)).slice(0, 8);
    patterns.push({
      id: `pat-mod-${slug(category)}`,
      name: `${category} module pattern`,
      category: "Module",
      occurrences: nodes.length,
      projectIds,
      successRate:
        projectIds.length === 0
          ? 0
          : Math.round(
              (nodes.filter((n) => (n.successScore ?? 0) >= 60).length /
                Math.max(1, nodes.length)) *
                100,
            ),
      constituents: tags,
      recommendation:
        projectIds.length > 0
          ? `${category} appears across ${projectIds.length} project(s). Suggest reusing established ${category} boundaries.`
          : `${category} pattern observed`,
    });
  }

  return patterns.sort((a, b) => b.occurrences - a.occurrences);
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k) ?? [];
    list.push(item);
    map.set(k, list);
  }
  return map;
}

function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
}
