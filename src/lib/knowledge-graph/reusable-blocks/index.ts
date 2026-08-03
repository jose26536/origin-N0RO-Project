import type { GlobalMemoryStore, ReusableBlock } from "../types";
import { classifyBlock } from "../ingest";

const ORDER = [
  "Authentication",
  "Payments",
  "Notifications",
  "Users",
  "Dashboard",
  "Admin",
  "Billing",
  "Search",
  "AI",
  "Storage",
] as const;

export function buildReusableBlocks(store: GlobalMemoryStore): ReusableBlock[] {
  const modules = store.nodes.filter((n) => n.kind === "module");
  const blocks: ReusableBlock[] = [];

  for (const category of ORDER) {
    const matched = modules.filter(
      (m) => (m.metadata.category ?? classifyBlock(m.label)) === category,
    );
    if (matched.length === 0) continue;
    const projectIds = [
      ...new Set(
        matched.map((m) => m.projectId).filter((x): x is string => Boolean(x)),
      ),
    ];
    const successNodes = store.nodes.filter(
      (n) =>
        n.kind === "success" &&
        n.projectId &&
        projectIds.includes(n.projectId),
    );
    const successRate =
      projectIds.length === 0
        ? 0
        : Math.round(
            (successNodes.length / Math.max(1, projectIds.length)) * 100,
          );

    blocks.push({
      id: `block-${category.toLowerCase()}`,
      name: category,
      category,
      projectIds,
      moduleIds: matched.map((m) => m.id),
      usageCount: matched.length,
      successRate,
      summary: `${category} knowledge block — ${matched.length} modules across ${projectIds.length} project(s)`,
    });
  }

  return blocks;
}
