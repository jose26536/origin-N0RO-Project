import type { BlueprintPayload } from "@/lib/brain/types";
import type { CostIntelligence, CostLine } from "./types";

export function explainCost(blueprint: BlueprintPayload): CostIntelligence {
  const currency = blueprint.pricing?.currency ?? "USD";
  const breakdown = blueprint.pricing?.priceBreakdown ?? [];
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const lines: CostLine[] = [];

  if (breakdown.length > 0) {
    for (const [index, row] of breakdown.entries()) {
      lines.push({
        id: `cost-${index}`,
        item: row.item,
        amount: row.amount,
        currency,
        reason: reasonForItem(row.item, blueprint),
        category: categorize(row.item),
      });
    }
  } else {
    // Synthesize explanatory lines from blueprint signals
    const auth = blueprint.architecture?.authentication;
    if (auth && !/none/i.test(auth)) {
      lines.push({
        id: "cost-auth",
        item: "Authentication",
        amount: 4500,
        currency,
        reason: `Auth strategy (${auth.slice(0, 80)}) requires session/token flows, account recovery, and protected routes.`,
        category: "Security",
      });
    }
    if (
      blueprint.architecture?.payments &&
      !/none|n\/a/i.test(blueprint.architecture.payments)
    ) {
      lines.push({
        id: "cost-payments",
        item: "Payments",
        amount: 3100,
        currency,
        reason: `Payment integration (${blueprint.architecture.payments.slice(0, 80)}) includes checkout, webhooks, and reconciliation.`,
        category: "Integrations",
      });
    }
    const dashboards = features.filter((f) =>
      /dashboard|analytics|admin/i.test(f.name),
    );
    if (dashboards.length || (blueprint.product?.applicationPages.length ?? 0) >= 5) {
      lines.push({
        id: "cost-dashboard",
        item: "Dashboard & product UI",
        amount: 8000,
        currency,
        reason: "Multiple application screens and data views drive design + frontend effort.",
        category: "Product",
      });
    }
    const aiFeatures = features.filter((f) => /ai|llm|recommend|generat/i.test(f.name));
    if (aiFeatures.length) {
      lines.push({
        id: "cost-ai",
        item: "AI features",
        amount: 14000,
        currency,
        reason: `${aiFeatures.length} AI-oriented capabilities require model wiring, evaluation, and cost controls.`,
        category: "AI",
      });
    }
    for (const feature of features.filter((f) => f.priority === "P0").slice(0, 5)) {
      lines.push({
        id: `cost-f-${feature.name}`,
        item: feature.name,
        amount: feature.priority === "P0" ? 4200 : 2800,
        currency,
        reason: `${feature.priority} feature — ${feature.description.slice(0, 120)}`,
        category: "Features",
      });
    }
  }

  const total =
    blueprint.pricing?.estimatedFixedPrice ??
    lines.reduce((s, l) => s + l.amount, 0);

  return {
    currency,
    total,
    lines,
    narrative:
      blueprint.pricing?.assumptions?.[0] ??
      "Pricing reflects scope complexity, integrations, and delivery risk encoded in the Blueprint.",
  };
}

function categorize(item: string): string {
  const v = item.toLowerCase();
  if (/auth|security|rbac/.test(v)) return "Security";
  if (/pay|stripe|billing/.test(v)) return "Integrations";
  if (/ai|llm|model/.test(v)) return "AI";
  if (/design|ux|ui/.test(v)) return "Design";
  if (/test|qa/.test(v)) return "Quality";
  if (/deploy|infra|devops/.test(v)) return "Infrastructure";
  if (/manage|pm|support/.test(v)) return "Delivery";
  return "Development";
}

function reasonForItem(item: string, blueprint: BlueprintPayload): string {
  const v = item.toLowerCase();
  if (/develop/.test(v)) {
    return `Core build for ${blueprint.technical?.recommendedFeatures.length ?? 0} planned features across the selected stack.`;
  }
  if (/design/.test(v)) {
    return `UX for ${blueprint.product?.applicationPages.length ?? 0} application screens and navigation structure.`;
  }
  if (/test|qa/.test(v)) {
    return "Regression coverage for auth, payments, and critical API contracts.";
  }
  if (/deploy/.test(v)) {
    return "Environments, release pipeline, and production cutover.";
  }
  if (/manage|project/.test(v)) {
    return "Coordination across phases, stakeholders, and milestone reviews.";
  }
  if (/support/.test(v)) {
    return "Post-launch stabilization window included in the fixed engagement.";
  }
  if (/ai/.test(v)) {
    return "Model integration, prompt/eval loops, and usage controls.";
  }
  if (/auth/.test(v)) {
    return blueprint.architecture?.authentication
      ? `Implements ${blueprint.architecture.authentication.slice(0, 100)}.`
      : "Account security and session handling.";
  }
  if (/stripe|pay/.test(v)) {
    return blueprint.architecture?.payments
      ? `Implements ${blueprint.architecture.payments.slice(0, 100)}.`
      : "Checkout and payment lifecycle.";
  }
  return `Derived from Blueprint pricing for ${blueprint.startupName}.`;
}
