import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { AiSuggestion, ComponentRegistryItem } from "./types";

export function generateAiSuggestions(input: {
  app: ProductAppSpec;
  registry: ComponentRegistryItem[];
}): AiSuggestion[] {
  const now = new Date().toISOString();
  const suggestions: AiSuggestion[] = [];

  const hero = input.registry.find((c) => c.id === "landing.cta");
  if (hero) {
    suggestions.push({
      id: `sug-cta-${hero.id}`,
      componentId: hero.id,
      title: "Users may miss this CTA",
      detail:
        "Increase contrast and size of the primary landing CTA so first-time visitors convert faster.",
      severity: "warn",
      status: "open",
      createdAt: now,
    });
  }

  const dash = input.registry.find((c) => c.id === "dashboard.stats");
  if (dash) {
    suggestions.push({
      id: `sug-dash-${dash.id}`,
      componentId: dash.id,
      title: "Dashboard feels crowded",
      detail:
        "Reduce card density and emphasize one primary metric to improve scanability.",
      severity: "info",
      status: "open",
      createdAt: now,
    });
  }

  const pricing = input.registry.find((c) => c.id === "billing.pricing");
  if (pricing) {
    suggestions.push({
      id: `sug-price-${pricing.id}`,
      componentId: pricing.id,
      title: "Pricing should be simplified",
      detail: "Highlight a single recommended plan and soften secondary options.",
      severity: "info",
      status: "open",
      createdAt: now,
    });
  }

  if (input.app.layout === "sidebar" && input.app.routes.filter((r) => r.inNav).length > 7) {
    suggestions.push({
      id: "sug-nav-depth",
      componentId: "shell.sidebar",
      title: "Navigation is too deep",
      detail: "Group secondary items or switch dense destinations to a top utility menu.",
      severity: "warn",
      status: "open",
      createdAt: now,
    });
  }

  suggestions.push({
    id: "sug-a11y",
    componentId: "shell.header",
    title: "Accessibility could improve",
    detail: "Ensure focus rings and aria-labels on search and theme controls.",
    severity: "info",
    status: "open",
    createdAt: now,
  });

  return suggestions;
}

export function buildCollaborationReport(input: {
  comments: Array<{ status: string; createdAt: string }>;
  changes: Array<{ status: string; updatedAt: string; aiSummary: string }>;
  suggestions: Array<{ status: string }>;
}): import("./types").CollaborationReport {
  const accepted = input.changes.filter((c) =>
    ["approved", "frozen"].includes(c.status),
  ).length;
  const rejected = input.changes.filter((c) => c.status === "rejected").length;
  const pending = input.changes.filter((c) =>
    ["draft", "pending", "ai_applied", "customer_review"].includes(c.status),
  ).length;

  const timeline = [
    ...input.changes.map((c) => ({
      at: c.updatedAt,
      label: `${c.status}: ${c.aiSummary.slice(0, 60)}`,
    })),
    ...input.comments.map((c) => ({
      at: c.createdAt,
      label: `Comment ${c.status}`,
    })),
  ]
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .slice(-20);

  return {
    generatedAt: new Date().toISOString(),
    accepted,
    rejected,
    pending,
    openComments: input.comments.filter((c) => c.status === "open").length,
    resolvedComments: input.comments.filter((c) => c.status === "resolved").length,
    suggestionsOpen: input.suggestions.filter((s) => s.status === "open").length,
    timeline,
  };
}
