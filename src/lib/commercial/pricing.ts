import type { BlueprintPayload } from "@/lib/brain/types";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { CommercialAnalysis, CommercialLineItem, ScopeItemPriority } from "./types";

const HOURLY = Number(process.env.COMMERCIAL_HOURLY_RATE ?? "95");
const CURRENCY = process.env.PROPOSAL_CURRENCY?.trim() || "EUR";
const TAX = Number(process.env.PROPOSAL_TAX_RATE ?? "0.20");
const DEPOSIT = Number(process.env.PROPOSAL_DEPOSIT_PERCENT ?? "0.30");
const ROUND = 50;

export function commercialCurrency() {
  return CURRENCY;
}

export function commercialTaxRate() {
  return TAX;
}

export function commercialDepositPercent() {
  return DEPOSIT;
}

function roundMoney(n: number) {
  return Math.round(n / ROUND) * ROUND;
}

function hoursToAmount(hours: number) {
  return roundMoney(hours * HOURLY);
}

function moduleFromBlueprint(input: {
  blueprint: BlueprintPayload;
  app?: ProductAppSpec | null;
  analysis: CommercialAnalysis;
}): CommercialLineItem[] {
  const { blueprint, app, analysis } = input;
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const items: CommercialLineItem[] = [];

  const push = (
    id: string,
    label: string,
    hours: number,
    explanation: string,
    priority: ScopeItemPriority,
    removable = true,
  ) => {
    items.push({
      id,
      label,
      category: "module",
      hours,
      amount: hoursToAmount(hours),
      explanation,
      included: true,
      removable,
      priority,
    });
  };

  const needsAuth = !/minimal gated/i.test(
    blueprint.architecture?.authentication ?? "",
  );
  const needsPayments = Boolean(
    blueprint.architecture?.payments &&
      !/no payment/i.test(blueprint.architecture.payments),
  );
  const needsAdmin =
    Boolean(app?.routes.some((r) => r.page === "admin")) ||
    Boolean(blueprint.product?.applicationPages.some((p) => /admin/i.test(p.name)));

  if (needsAuth) {
    push(
      "auth",
      "Authentication",
      28 + analysis.businessComplexity * 12,
      "Sign-in, sessions, password recovery, and role gates for protected routes.",
      "must",
      false,
    );
  }

  if (needsPayments) {
    push(
      "payments",
      "Payments",
      42 + analysis.businessComplexity * 16,
      "Checkout, webhooks, invoice records, and sandbox→live cutover for the payment rail.",
      "must",
    );
  }

  if (needsAdmin) {
    push(
      "admin",
      "Admin",
      32 + analysis.moduleCount * 4,
      "Operator console for users, configuration, and privileged actions.",
      "should",
    );
  }

  push(
    "dashboard",
    "Dashboard",
    36 + (app?.features.charts ? 12 : 0),
    "Home workspace with live metrics, navigation into modules, and status overview.",
    "must",
    false,
  );

  const mobileHint =
    /mobile|ios|android/i.test(
      (blueprint.architecture?.technicalStack ?? []).join(" "),
    ) || /mobile/i.test(blueprint.roadmap?.estimatedTimeline ?? "");
  if (mobileHint) {
    push(
      "mobile",
      "Mobile",
      48,
      "Responsive mobile experience for primary flows (PWA/responsive — not native unless scoped).",
      "should",
    );
  }

  // Entity / feature modules from app or blueprint features
  if (app?.entities.length) {
    for (const entity of app.entities) {
      push(
        `entity.${entity.id}`,
        entity.plural,
        24 + entity.fields.length * 2,
        `CRUD workspace for ${entity.plural}: list, search, filters, create/edit dialogs.`,
        "must",
      );
    }
  } else {
    for (const feature of features.slice(0, 10)) {
      const priority: ScopeItemPriority =
        feature.priority === "P0"
          ? "must"
          : feature.priority === "P1"
            ? "should"
            : feature.priority === "P2"
              ? "could"
              : "should";
      push(
        `feature.${feature.name.toLowerCase().replace(/\s+/g, "-")}`,
        feature.name,
        feature.priority === "P0" ? 36 : feature.priority === "P1" ? 24 : 16,
        feature.description || `Implement ${feature.name} as specified in the Blueprint.`,
        priority,
        feature.priority === "P2",
      );
    }
  }

  for (const integration of analysis.integrations.slice(0, 6)) {
    push(
      `int.${integration.toLowerCase().replace(/\s+/g, "-").slice(0, 40)}`,
      `Integration · ${integration}`,
      18,
      `Connect and harden ${integration} with error handling and observability.`,
      "should",
    );
  }

  if (app?.routes.some((r) => r.page === "onboarding") || features.some((f) => /onboard/i.test(f.name))) {
    push(
      "onboarding",
      "Onboarding",
      16,
      "First-run experience that activates the workspace without support tickets.",
      "should",
    );
  }

  return items;
}

/** Build transparent line items — never a single opaque lump sum. */
export function buildCommercialLineItems(input: {
  blueprint: BlueprintPayload;
  app?: ProductAppSpec | null;
  analysis: CommercialAnalysis;
}): CommercialLineItem[] {
  const modules = moduleFromBlueprint(input);
  const { analysis } = input;

  const moduleHours = modules
    .filter((m) => m.included)
    .reduce((s, m) => s + m.hours, 0);

  const engHours = Math.round(moduleHours * 0.15);
  const qaHours = Math.round(moduleHours * 0.22);
  const infraHours = 24 + analysis.businessComplexity * 20;
  const deployHours = 16 + analysis.deploymentWeeks * 8;
  const supportHours = 20;
  const riskHours =
    analysis.riskBand === "high" ? 40 : analysis.riskBand === "medium" ? 22 : 10;
  const contingencyHours = Math.round(moduleHours * 0.1);
  const marginHours = Math.round(moduleHours * 0.12);

  const overhead: CommercialLineItem[] = [
    {
      id: "engineering.coordination",
      label: "Engineering coordination",
      category: "engineering",
      hours: engHours,
      amount: hoursToAmount(engHours),
      explanation: "Architecture alignment, code review, and module integration across the critical path.",
      included: true,
      removable: false,
      priority: "must",
    },
    {
      id: "qa",
      label: "QA & acceptance testing",
      category: "qa",
      hours: qaHours,
      amount: hoursToAmount(qaHours),
      explanation: `Test plan, regression on ${analysis.screenCount} screens, and milestone acceptance.`,
      included: true,
      removable: false,
      priority: "must",
    },
    {
      id: "infra",
      label: "Infrastructure",
      category: "infra",
      hours: infraHours,
      amount: hoursToAmount(infraHours),
      explanation: analysis.infrastructureNotes.join(" · "),
      included: true,
      removable: false,
      priority: "must",
    },
    {
      id: "deploy",
      label: "Deployment",
      category: "deploy",
      hours: deployHours,
      amount: hoursToAmount(deployHours),
      explanation: "CI/CD, staging, production cutover, and rollback runbook.",
      included: true,
      removable: false,
      priority: "must",
    },
    {
      id: "support",
      label: "Launch support",
      category: "support",
      hours: supportHours,
      amount: hoursToAmount(supportHours),
      explanation: "Hypercare window after go-live for defects in delivered scope.",
      included: true,
      removable: true,
      priority: "should",
    },
    {
      id: "risk.buffer",
      label: `Project risk (${analysis.riskBand})`,
      category: "risk",
      hours: riskHours,
      amount: hoursToAmount(riskHours),
      explanation: `Buffer sized to ${analysis.riskBand} risk — dependencies, unknowns, and schedule pressure.`,
      included: true,
      removable: true,
      priority: "should",
    },
    {
      id: "contingency",
      label: "Contingency",
      category: "contingency",
      hours: contingencyHours,
      amount: hoursToAmount(contingencyHours),
      explanation: "Reserved capacity for scope clarification without silent quality cuts.",
      included: true,
      removable: true,
      priority: "could",
    },
    {
      id: "margin",
      label: "Delivery margin",
      category: "margin",
      hours: marginHours,
      amount: hoursToAmount(marginHours),
      explanation: "Sustainable delivery margin — quality is never reduced to hit a number.",
      included: true,
      removable: false,
      priority: "must",
    },
  ];

  return [...modules, ...overhead];
}

export function sumIncluded(items: CommercialLineItem[]) {
  const included = items.filter((i) => i.included);
  const subtotal = roundMoney(included.reduce((s, i) => s + i.amount, 0));
  const contingency =
    included.find((i) => i.id === "contingency")?.amount ?? 0;
  const margin = included.find((i) => i.id === "margin")?.amount ?? 0;
  const taxAmount = roundMoney(subtotal * TAX);
  const total = subtotal + taxAmount;
  const depositAmount = roundMoney(total * DEPOSIT);
  return { subtotal, contingency, margin, taxAmount, total, depositAmount };
}
