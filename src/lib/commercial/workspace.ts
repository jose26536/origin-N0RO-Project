import type { BlueprintPayload } from "@/lib/brain/types";
import type {
  CommercialLineItem,
  CommercialRisk,
  CommercialWorkspace,
  MilestoneItem,
  NegotiationSuggestion,
  PaymentOption,
  PaymentPlanId,
  RoiProjection,
  TimelineWeek,
} from "./types";
import { analyseCommercialContext } from "./analysis";
import {
  buildCommercialLineItems,
  commercialCurrency,
  commercialDepositPercent,
  commercialTaxRate,
  sumIncluded,
} from "./pricing";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";

function id() {
  return crypto.randomUUID();
}

function buildTimeline(
  analysis: CommercialWorkspace["analysis"],
  lineItems: CommercialLineItem[],
): TimelineWeek[] {
  const totalWeeks =
    analysis.engineeringWeeks + analysis.qaWeeks + analysis.deploymentWeeks;
  const weeks: TimelineWeek[] = [];
  const modules = lineItems.filter(
    (i) => i.category === "module" && i.included,
  );

  for (let w = 1; w <= totalWeeks; w++) {
    const phase =
      w <= Math.ceil(analysis.engineeringWeeks * 0.35)
        ? "foundation"
        : w <= analysis.engineeringWeeks
          ? "build"
          : w <= analysis.engineeringWeeks + analysis.qaWeeks
            ? "qa"
            : "launch";

    const moduleSlice = modules[(w - 1) % Math.max(modules.length, 1)];
    weeks.push({
      week: w,
      label: `Week ${w}`,
      focus:
        phase === "foundation"
          ? "Architecture, auth, design system"
          : phase === "build"
            ? moduleSlice?.label ?? "Feature delivery"
            : phase === "qa"
              ? "QA, hardening, acceptance"
              : "Deploy, hypercare, handoff",
      deliverables:
        phase === "foundation"
          ? ["Repo + CI", "Auth shell", "Approved UI contract"]
          : phase === "build"
            ? [moduleSlice?.label ?? "Module increment", "Internal demo"]
            : phase === "qa"
              ? ["Test report", "Bug bash fixes"]
              : ["Production cutover", "Runbook"],
      dependencies:
        w === 1
          ? []
          : [`Week ${w - 1} complete`],
      onCriticalPath: phase !== "qa" || w === analysis.engineeringWeeks + 1,
      risk:
        analysis.riskBand === "high" && phase === "build"
          ? "Integration slip risk"
          : undefined,
    });
  }
  return weeks;
}

function buildMilestones(
  timeline: TimelineWeek[],
  total: number,
): MilestoneItem[] {
  const last = timeline[timeline.length - 1]?.week ?? 10;
  const points = [
    { id: "m1", name: "Foundation", week: Math.max(2, Math.round(last * 0.2)), percent: 20 },
    { id: "m2", name: "Core product", week: Math.max(4, Math.round(last * 0.5)), percent: 35 },
    { id: "m3", name: "Hardening", week: Math.max(6, Math.round(last * 0.75)), percent: 25 },
    { id: "m4", name: "Launch", week: last, percent: 20 },
  ];
  return points.map((p) => ({
    ...p,
    amount: Math.round((total * p.percent) / 100),
    deliverables:
      timeline.find((t) => t.week === p.week)?.deliverables ?? [p.name],
    locked: false,
  }));
}

function buildPaymentOptions(total: number, milestones: MilestoneItem[]): PaymentOption[] {
  const money = (pct: number) => Math.round((total * pct) / 100);
  const options: PaymentOption[] = [
    {
      id: "full",
      label: "100% upfront",
      description: "Pay the full engagement before kickoff.",
      schedule: [{ label: "Kickoff", percent: 100, amount: total }],
      recommended: false,
      why: "Simplest accounting; best when budget is already reserved.",
    },
    {
      id: "fifty_fifty",
      label: "50 / 50",
      description: "Half at kickoff, half at launch acceptance.",
      schedule: [
        { label: "Kickoff", percent: 50, amount: money(50) },
        { label: "Launch", percent: 50, amount: money(50) },
      ],
      recommended: total < 45000,
      why: "Balanced cash flow for mid-size builds.",
    },
    {
      id: "monthly",
      label: "Monthly",
      description: "Equal monthly installments across the delivery window.",
      schedule: [1, 2, 3, 4].map((n) => ({
        label: `Month ${n}`,
        percent: 25,
        amount: money(25),
      })),
      recommended: false,
      why: "Smooths spend when cash flow is the constraint.",
    },
    {
      id: "milestone",
      label: "Milestone based",
      description: "Pay as each milestone is accepted.",
      schedule: milestones.map((m) => ({
        label: m.name,
        percent: m.percent,
        amount: m.amount,
      })),
      recommended: total >= 45000,
      why: "Aligns payment with delivered value — recommended for larger engagements.",
    },
    {
      id: "subscription",
      label: "Subscription build",
      description: "Monthly platform + delivery fee during build, then support plan.",
      schedule: [
        { label: "Setup", percent: 20, amount: money(20) },
        { label: "Monthly × delivery", percent: 60, amount: money(60) },
        { label: "Launch", percent: 20, amount: money(20) },
      ],
      recommended: false,
      why: "When you want build + ongoing product partnership.",
    },
    {
      id: "retainer",
      label: "Retainer",
      description: "Lower build fee with committed monthly capacity after launch.",
      schedule: [
        { label: "Build deposit", percent: 40, amount: money(40) },
        { label: "Mid delivery", percent: 30, amount: money(30) },
        { label: "Launch + retainer start", percent: 30, amount: money(30) },
      ],
      recommended: false,
      why: "Best if continuous iteration after v1 is certain.",
    },
  ];
  if (!options.some((o) => o.recommended)) {
    options[1]!.recommended = true;
  }
  return options;
}

function buildRoi(
  blueprint: BlueprintPayload,
  developmentCost: number,
): RoiProjection {
  const priceHint = blueprint.pricing?.estimatedFixedPrice ?? developmentCost;
  const arpu = Math.max(49, Math.round(priceHint / 400));
  const customersY1 = Math.max(40, Math.round(80 * (blueprint.business?.targetCustomers.length ?? 1)));
  const estimatedRevenueYear1 = arpu * customersY1 * 12 * 0.35;
  const monthlyNet = estimatedRevenueYear1 / 12 - developmentCost / 24;
  const breakEvenMonths = Math.max(
    3,
    Math.ceil(developmentCost / Math.max(estimatedRevenueYear1 / 12, 1)),
  );
  const roi =
    ((estimatedRevenueYear1 - developmentCost) / Math.max(developmentCost, 1)) *
    100;

  return {
    developmentCost,
    estimatedRevenueYear1: Math.round(estimatedRevenueYear1),
    breakEvenMonths,
    estimatedRoiPercent: Math.round(roi),
    paybackMonths: breakEvenMonths,
    growthPotential:
      roi > 80
        ? "Strong — product can fund itself within the first year under base assumptions."
        : "Moderate — validate willingness to pay early; defer nice-to-haves.",
    businessImpact: [
      blueprint.business?.solution ?? "Ship a sellable v1",
      `Target: ${blueprint.business?.targetCustomers?.[0] ?? "early customers"}`,
      `Model: ${blueprint.business?.businessModel ?? "SaaS"}`,
      monthlyNet > 0
        ? "Projected contribution positive within payback window"
        : "Treat v1 as learning capital; tighten scope if needed",
    ],
  };
}

function buildRisks(
  blueprint: BlueprintPayload,
  analysis: CommercialWorkspace["analysis"],
): CommercialRisk[] {
  const risks: CommercialRisk[] = [
    {
      id: "r.complexity",
      band: analysis.riskBand,
      title: "Delivery complexity",
      detail: analysis.summary,
      owner: "noro",
    },
    {
      id: "r.feedback",
      band: "medium",
      title: "Feedback latency",
      detail: "Milestone acceptance delayed more than 2 business days slips the critical path.",
      owner: "customer",
    },
    {
      id: "r.scope",
      band: "medium",
      title: "Scope creep",
      detail: "Features outside the approved product contract require a new commercial version.",
      owner: "shared",
    },
  ];

  for (const [i, risk] of (blueprint.business?.risks ?? []).slice(0, 4).entries()) {
    risks.push({
      id: `r.biz.${i}`,
      band: i === 0 ? "high" : "medium",
      title: "Business risk",
      detail: risk,
      owner: "shared",
    });
  }

  if (analysis.integrations.length > 2) {
    risks.push({
      id: "r.integrations",
      band: "high",
      title: "Third-party dependencies",
      detail: `Integrations (${analysis.integrations.slice(0, 3).join(", ")}) can delay QA if vendor sandboxes are late.`,
      owner: "shared",
    });
  }

  return risks;
}

export function createCommercialWorkspace(input: {
  blueprint: BlueprintPayload;
  app?: ProductAppSpec | null;
}): CommercialWorkspace {
  const analysis = analyseCommercialContext(input);
  const lineItems = buildCommercialLineItems({
    blueprint: input.blueprint,
    app: input.app,
    analysis,
  });
  const sums = sumIncluded(lineItems);
  const timeline = buildTimeline(analysis, lineItems);
  const milestones = buildMilestones(timeline, sums.total);
  const paymentOptions = buildPaymentOptions(sums.total, milestones);
  const selected =
    paymentOptions.find((p) => p.recommended)?.id ?? ("fifty_fifty" as PaymentPlanId);

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    analysis,
    lineItems,
    currency: commercialCurrency(),
    ...sums,
    taxRate: commercialTaxRate(),
    depositPercent: commercialDepositPercent(),
    timeline,
    milestones,
    paymentOptions,
    selectedPaymentPlan: selected,
    roi: buildRoi(input.blueprint, sums.subtotal),
    risks: buildRisks(input.blueprint, analysis),
    assumptions: [
      ...(input.blueprint.pricing?.assumptions ?? []),
      "Approved Product Preview is the UI contract",
      "Founder feedback within two business days per milestone",
      "Single primary production environment for v1",
    ],
    customerResponsibilities: [
      "Provide brand assets and access credentials promptly",
      "Nominate a single decision-maker for scope calls",
      "Accept or reject milestones within the SLA",
      "Confirm test-mode payment on NORO (no real charge) before Execution OS unlocks",
    ],
    negotiationLog: [],
    changeLog: [
      {
        id: id(),
        at: new Date().toISOString(),
        note: "Initial AI commercial analysis",
        totalBefore: 0,
        totalAfter: sums.total,
      },
    ],
  };
}

export function toggleScopeItem(
  workspace: CommercialWorkspace,
  itemId: string,
  included: boolean,
): CommercialWorkspace {
  const item = workspace.lineItems.find((i) => i.id === itemId);
  if (!item || !item.removable) return workspace;
  const before = workspace.total;
  const lineItems = workspace.lineItems.map((i) =>
    i.id === itemId ? { ...i, included } : i,
  );
  const sums = sumIncluded(lineItems);
  const timeline = buildTimeline(workspace.analysis, lineItems);
  const milestones = buildMilestones(timeline, sums.total).map((m, idx) => ({
    ...m,
    week: workspace.milestones[idx]?.week ?? m.week,
    locked: workspace.milestones[idx]?.locked ?? false,
  }));
  const paymentOptions = buildPaymentOptions(sums.total, milestones);

  return {
    ...workspace,
    version: workspace.version + 1,
    lineItems,
    ...sums,
    timeline,
    milestones,
    paymentOptions,
    roi: {
      ...workspace.roi,
      developmentCost: sums.subtotal,
      estimatedRoiPercent: Math.round(
        ((workspace.roi.estimatedRevenueYear1 - sums.subtotal) /
          Math.max(sums.subtotal, 1)) *
          100,
      ),
      paybackMonths: Math.max(
        3,
        Math.ceil(
          sums.subtotal / Math.max(workspace.roi.estimatedRevenueYear1 / 12, 1),
        ),
      ),
      breakEvenMonths: Math.max(
        3,
        Math.ceil(
          sums.subtotal / Math.max(workspace.roi.estimatedRevenueYear1 / 12, 1),
        ),
      ),
    },
    changeLog: [
      {
        id: id(),
        at: new Date().toISOString(),
        note: `${included ? "Included" : "Removed"} ${item.label}`,
        totalBefore: before,
        totalAfter: sums.total,
      },
      ...workspace.changeLog,
    ],
  };
}

export function setPaymentPlan(
  workspace: CommercialWorkspace,
  plan: PaymentPlanId,
): CommercialWorkspace {
  return {
    ...workspace,
    selectedPaymentPlan: plan,
    depositPercent:
      plan === "full"
        ? 1
        : plan === "fifty_fifty"
          ? 0.5
          : plan === "milestone"
            ? (workspace.milestones[0]?.percent ?? 20) / 100
            : workspace.depositPercent,
    depositAmount:
      plan === "full"
        ? workspace.total
        : plan === "fifty_fifty"
          ? Math.round(workspace.total * 0.5)
          : plan === "milestone"
            ? workspace.milestones[0]?.amount ?? workspace.depositAmount
            : workspace.depositAmount,
    version: workspace.version + 1,
    changeLog: [
      {
        id: id(),
        at: new Date().toISOString(),
        note: `Payment plan → ${plan}`,
        totalBefore: workspace.total,
        totalAfter: workspace.total,
      },
      ...workspace.changeLog,
    ],
  };
}

export function moveMilestoneWeek(
  workspace: CommercialWorkspace,
  milestoneId: string,
  week: number,
): CommercialWorkspace {
  const milestones = workspace.milestones.map((m) =>
    m.id === milestoneId && !m.locked
      ? { ...m, week: Math.max(1, week) }
      : m,
  );
  return {
    ...workspace,
    milestones,
    version: workspace.version + 1,
    changeLog: [
      {
        id: id(),
        at: new Date().toISOString(),
        note: `Milestone ${milestoneId} → week ${week}`,
        totalBefore: workspace.total,
        totalAfter: workspace.total,
      },
      ...workspace.changeLog,
    ],
  };
}

export function negotiateCommercial(
  workspace: CommercialWorkspace,
  message: string,
): CommercialWorkspace {
  const lower = message.toLowerCase();
  const suggestions: NegotiationSuggestion[] = [];

  if (/expensive|cost|price|budget|cheaper|too much/.test(lower)) {
    suggestions.push(
      {
        id: id(),
        title: "Reduce scope",
        detail: "Defer removable could/should items — price drops without cutting quality.",
        impact: "Lower total; same engineering standards",
        action: "reduce_scope",
      },
      {
        id: id(),
        title: "Split milestones",
        detail: "Milestone-based payments lower the upfront cash commitment.",
        impact: "Cash-flow relief, same scope",
        action: "split_milestones",
      },
      {
        id: id(),
        title: "Monthly payments",
        detail: "Spread the engagement across monthly installments.",
        impact: "Predictable monthly spend",
        action: "monthly_payments",
      },
    );
  }
  if (/fast|sooner|asap|timeline|quicker/.test(lower)) {
    suggestions.push({
      id: id(),
      title: "Move non-critical features",
      detail: "Shift could-have modules after launch milestone.",
      impact: "Shorter critical path",
      action: "move_features",
    });
  }
  if (/architecture|stack|simpler|alternative/.test(lower)) {
    suggestions.push({
      id: id(),
      title: "Alternative architecture",
      detail: "Prefer a simpler stack for v1 — revisit scale path after product-market fit.",
      impact: "May reduce infra/risk lines; quality bar unchanged",
      action: "alt_architecture",
    });
  }
  if (suggestions.length === 0) {
    suggestions.push({
      id: id(),
      title: "Transparent options",
      detail: "We can reduce scope, change payment shape, or re-phase milestones — never silent quality cuts.",
      impact: "You choose; AI recalculates",
      action: "reduce_scope",
    });
  }

  return {
    ...workspace,
    negotiationLog: [
      {
        id: id(),
        at: new Date().toISOString(),
        message,
        suggestions,
      },
      ...workspace.negotiationLog,
    ],
  };
}

export function applyNegotiationAction(
  workspace: CommercialWorkspace,
  action: NegotiationSuggestion["action"],
): CommercialWorkspace {
  if (action === "reduce_scope") {
    let next = workspace;
    for (const item of workspace.lineItems) {
      if (item.removable && item.included && (item.priority === "could" || item.priority === "should")) {
        if (item.category === "module" || item.id === "contingency" || item.id === "support") {
          next = toggleScopeItem(next, item.id, false);
        }
      }
    }
    return next;
  }
  if (action === "monthly_payments") {
    return setPaymentPlan(workspace, "monthly");
  }
  if (action === "split_milestones") {
    return setPaymentPlan(workspace, "milestone");
  }
  if (action === "move_features") {
    let next = workspace;
    const coulds = workspace.lineItems.filter(
      (i) => i.included && i.removable && i.priority === "could",
    );
    for (const c of coulds) next = toggleScopeItem(next, c.id, false);
    return next;
  }
  if (action === "alt_architecture") {
    let next = workspace;
    if (next.lineItems.find((i) => i.id === "risk.buffer")?.included) {
      next = toggleScopeItem(next, "risk.buffer", false);
    }
    return {
      ...next,
      assumptions: [
        "v1 uses the simpler approved architecture path",
        ...next.assumptions,
      ],
    };
  }
  return workspace;
}

/** Map commercial totals into proposal pricing-engine shape for persistence. */
export function commercialToPricingEngineResult(workspace: CommercialWorkspace) {
  const breakdown = [
    {
      key: "development",
      label: "Development",
      amount: workspace.lineItems
        .filter((i) => i.included && (i.category === "module" || i.category === "engineering"))
        .reduce((s, i) => s + i.amount, 0),
    },
    {
      key: "testing",
      label: "Testing",
      amount: workspace.lineItems
        .filter((i) => i.included && i.category === "qa")
        .reduce((s, i) => s + i.amount, 0),
    },
    {
      key: "deployment",
      label: "Deployment",
      amount: workspace.lineItems
        .filter((i) => i.included && (i.category === "deploy" || i.category === "infra"))
        .reduce((s, i) => s + i.amount, 0),
    },
    {
      key: "support",
      label: "Support",
      amount: workspace.lineItems
        .filter((i) => i.included && i.category === "support")
        .reduce((s, i) => s + i.amount, 0),
    },
    {
      key: "risk_contingency",
      label: "Risk & contingency",
      amount: workspace.lineItems
        .filter(
          (i) =>
            i.included &&
            (i.category === "risk" || i.category === "contingency" || i.category === "margin"),
        )
        .reduce((s, i) => s + i.amount, 0),
    },
  ];

  return {
    currency: workspace.currency,
    featureCount: workspace.analysis.featureCount,
    complexityScore: workspace.analysis.businessComplexity,
    integrationCount: workspace.analysis.integrations.length,
    aiModuleCount: workspace.lineItems.some((i) => /ai/i.test(i.label)) ? 1 : 0,
    platformCount: workspace.lineItems.some((i) => i.id === "mobile") ? 2 : 1,
    timelineFactor: 1,
    riskLevel: workspace.analysis.riskBand,
    breakdown,
    subtotal: workspace.subtotal,
    taxRate: workspace.taxRate,
    taxAmount: workspace.taxAmount,
    depositPercent: workspace.depositPercent,
    depositAmount: workspace.depositAmount,
    remainingBalance: workspace.total - workspace.depositAmount,
    total: workspace.total,
  };
}
