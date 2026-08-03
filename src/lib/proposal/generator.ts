import type { BlueprintPayload } from "@/lib/brain/types";
import { PRICING_CONFIG, calculateProposalPrice } from "./pricing-engine";
import type {
  PricingEngineResult,
  ProposalSectionContent,
  ProposalSectionData,
  ProposalSectionKey,
} from "./types";

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function complexityScore(blueprint: BlueprintPayload): number {
  const text = blueprint.technical?.complexityAssessment?.toLowerCase() ?? "";
  let score = 0.45;
  if (text.includes("high")) score += 0.25;
  if (text.includes("moderate")) score += 0.1;
  if ((blueprint.technical?.recommendedFeatures.length ?? 0) > 8) score += 0.1;
  if ((blueprint.technical?.integrationNeeds.length ?? 0) > 2) score += 0.08;
  if (
    (blueprint.architecture?.technicalStack ?? []).some((s) =>
      s.toLowerCase().includes("ai"),
    )
  ) {
    score += 0.08;
  }
  return Math.min(score, 1);
}

function timelineFactor(blueprint: BlueprintPayload): number {
  const timeline = blueprint.roadmap?.estimatedTimeline?.toLowerCase() ?? "";
  if (timeline.includes("asap") || timeline.includes("aggress")) {
    return PRICING_CONFIG.timelinePremium.asap;
  }
  if (timeline.includes("1 month") || timeline.includes("4 week")) {
    return PRICING_CONFIG.timelinePremium.oneMonth;
  }
  if (timeline.includes("2 month") || timeline.includes("8 week")) {
    return PRICING_CONFIG.timelinePremium.twoMonths;
  }
  return PRICING_CONFIG.timelinePremium.flexible;
}

function riskLevel(
  blueprint: BlueprintPayload,
): "low" | "medium" | "high" {
  const risks = blueprint.business?.risks.length ?? 0;
  const score = complexityScore(blueprint);
  if (score >= 0.8 || risks >= 4) return "high";
  if (score >= 0.55 || risks >= 2) return "medium";
  return "low";
}

function aiModuleCount(blueprint: BlueprintPayload): number {
  const stack = blueprint.architecture?.technicalStack ?? [];
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const hits = [
    ...stack.filter((s) => /ai|openai|llm|ocr|voice/i.test(s)),
    ...features.filter((f) => /ai/i.test(f.name)),
  ];
  return Math.min(Math.max(hits.length, 0), 4);
}

export function derivePricingInputs(blueprint: BlueprintPayload) {
  return {
    featureCount: blueprint.technical?.recommendedFeatures.length ?? 4,
    complexityScore: complexityScore(blueprint),
    integrationCount: blueprint.technical?.integrationNeeds.length ?? 0,
    aiModuleCount: aiModuleCount(blueprint),
    platformCount: 1,
    timelineFactor: timelineFactor(blueprint),
    riskLevel: riskLevel(blueprint),
  };
}

function section(
  key: ProposalSectionKey,
  title: string,
  sortOrder: number,
  content: ProposalSectionContent,
): ProposalSectionData {
  return { key, title, sortOrder, content };
}

export function generateProposalDocument(blueprint: BlueprintPayload): {
  title: string;
  sections: ProposalSectionData[];
  pricing: PricingEngineResult;
} {
  if (!blueprint.business || !blueprint.technical || !blueprint.architecture) {
    throw new Error("Blueprint is incomplete. Cannot generate proposal.");
  }

  const pricing = calculateProposalPrice(derivePricingInputs(blueprint));
  const name = blueprint.startupName;
  const features = blueprint.technical.recommendedFeatures;
  const included = features.filter((f) => f.priority !== "P2");
  const excluded = features.filter((f) => f.priority === "P2");
  const weeks =
    blueprint.roadmap?.phases.reduce((sum, p) => sum + p.durationWeeks, 0) ?? 10;

  const needsAdmin = Boolean(
    blueprint.product?.applicationPages.some((p) =>
      /admin/i.test(p.name),
    ),
  );
  const needsPayments = !/no payment/i.test(blueprint.architecture.payments);
  const needsAuth = !/minimal gated/i.test(blueprint.architecture.authentication);

  const sections: ProposalSectionData[] = [
    section("executive_summary", "Executive Summary", 1, {
      headline: `${name} — Fixed-Price Product Engagement`,
      paragraphs: [
        blueprint.business.businessSummary,
        `N0RO will design and deliver a production-ready ${name} product aligned to your Blueprint, with a fixed commercial envelope of ${money(pricing.total, pricing.currency)} inclusive of tax.`,
        `Business goals center on solving “${blueprint.business.problem}” for ${blueprint.business.targetCustomers[0] ?? "your customers"}, with a clear outcome: a shippable v1 that validates willingness to pay and creates a foundation for scale.`,
      ],
    }),
    section("scope", "Project Scope", 2, {
      paragraphs: [
        `N0RO will build the ${name} product exactly as specified in the approved Blueprint — no speculative features beyond the agreed envelope.`,
      ],
      groups: [
        {
          title: "Included features",
          items: included.map((f) => `${f.name} (${f.priority}) — ${f.description}`),
        },
        {
          title: "Excluded features",
          items:
            excluded.length > 0
              ? excluded.map((f) => `${f.name} — deferred beyond v1`)
              : [
                  "Marketing website content production",
                  "Post-launch feature epics not listed in the Blueprint",
                  "Native mobile apps unless specified as the primary platform",
                ],
        },
        {
          title: "Assumptions",
          items: [
            ...(blueprint.pricing?.assumptions ?? []),
            "Founder feedback within two business days at each milestone",
            "Single primary persona for the initial release",
          ],
        },
        {
          title: "Scope boundaries",
          items: [
            "One production environment and one staging environment",
            "Blueprint is the single source of truth for scope",
            "Change requests outside scope are re-estimated as a new version",
          ],
        },
      ],
    }),
    section("deliverables", "Deliverables", 3, {
      groups: [
        {
          title: "Product & engineering",
          items: [
            "Frontend application",
            "Backend services & APIs",
            needsAdmin ? "Admin dashboard" : "Operational admin surfaces as required",
            needsAuth ? "Authentication & authorization" : "Access control foundation",
            needsPayments ? "Payments integration" : "Payment-ready architecture hooks",
            "Infrastructure as configured in the Blueprint",
            "Deployment pipelines to staging and production",
            "Technical documentation",
            "Full source code ownership transfer",
          ],
        },
        {
          title: "Assurance",
          items: [
            "30-day warranty for defects against agreed acceptance criteria",
            "Launch support window through go-live plus 14 days",
          ],
        },
      ],
    }),
    section("milestones", "Milestones", 4, {
      paragraphs: [
        blueprint.roadmap?.estimatedTimeline ??
          `Delivery is planned across approximately ${weeks} weeks.`,
      ],
      groups: (blueprint.roadmap?.phases ?? []).map((phase, index) => ({
        title: `Phase ${index + 1} — ${phase.name} (${phase.durationWeeks} weeks)`,
        items: phase.deliverables,
      })),
    }),
    section("technical_stack", "Technical Stack", 5, {
      groups: [
        {
          title: "Frontend",
          items: blueprint.architecture.frontendStack,
        },
        {
          title: "Backend",
          items: blueprint.architecture.backendStack,
        },
        {
          title: "Platform",
          items: [
            `Authentication: ${blueprint.architecture.authentication}`,
            `Storage: ${blueprint.architecture.storage}`,
            `Notifications: ${blueprint.architecture.notifications}`,
            `Payments: ${blueprint.architecture.payments}`,
            `Database: designed with ${blueprint.database?.tables.length ?? 0} core tables`,
            "Hosting: production-grade cloud deployment",
            ...(blueprint.technical.integrationNeeds.length
              ? [
                  `Integrations: ${blueprint.technical.integrationNeeds.join(", ")}`,
                ]
              : ["Integrations: none required for v1"]),
          ],
        },
      ],
    }),
    section("timeline", "Timeline", 6, {
      paragraphs: [
        "The following week-by-week plan is derived from the Blueprint roadmap and will be refined at kickoff without changing the fixed price.",
      ],
      groups: buildWeeklyPlan(blueprint, weeks),
    }),
    section("team", "Team", 7, {
      paragraphs: [
        "N0RO staffs a senior, accountable team for the engagement. Composition below reflects Blueprint complexity.",
      ],
      table: buildTeamTable(blueprint),
    }),
    section("fixed_price", "Fixed Price", 8, {
      headline: money(pricing.total, pricing.currency),
      paragraphs: [
        "Price is calculated by the N0RO pricing engine from Blueprint signals (features, complexity, integrations, AI modules, platforms, timeline pressure, and risk). It is not a free-text estimate.",
      ],
      metrics: [
        { label: "Subtotal", value: money(pricing.subtotal, pricing.currency) },
        {
          label: `Tax (${Math.round(pricing.taxRate * 100)}%)`,
          value: money(pricing.taxAmount, pricing.currency),
        },
        {
          label: `Deposit (${Math.round(pricing.depositPercent * 100)}%)`,
          value: money(pricing.depositAmount, pricing.currency),
        },
        {
          label: "Remaining balance",
          value: money(pricing.remainingBalance, pricing.currency),
        },
        { label: "Total", value: money(pricing.total, pricing.currency) },
      ],
      groups: [
        {
          title: "Breakdown",
          items: pricing.breakdown.map(
            (row) => `${row.label}: ${money(row.amount, pricing.currency)}`,
          ),
        },
      ],
    }),
    section("risks", "Risks", 9, {
      groups: [
        {
          title: "Technical risks",
          items: [
            blueprint.technical.complexityAssessment,
            needsPayments
              ? "Payment webhook reliability and entitlement sync"
              : "Deferred monetization may require later billing retrofit",
          ],
        },
        {
          title: "Business risks",
          items: blueprint.business.risks,
        },
        {
          title: "Timeline risks",
          items: [
            "Delayed founder feedback compresses QA windows",
            "Scope changes mid-phase require a new proposal version",
          ],
        },
        {
          title: "Dependencies",
          items: [
            "Access to third-party accounts for required integrations",
            "Brand assets and content inputs at kickoff",
            ...(blueprint.technical.integrationNeeds.map(
              (i) => `${i} API access and sandbox credentials`,
            ) || []),
          ],
        },
      ],
    }),
    section("warranty", "Warranty", 10, {
      paragraphs: [
        "N0RO warrants that deliverables will materially conform to the accepted Proposal and Blueprint for thirty (30) days after final acceptance.",
      ],
      groups: [
        {
          title: "Covered",
          items: [
            "Defects that break agreed acceptance criteria",
            "Regressions introduced by N0RO during the warranty window",
            "Critical production defects preventing core workflows",
          ],
        },
        {
          title: "Excluded",
          items: [
            "New feature requests and design changes",
            "Issues caused by third-party outages or customer infrastructure changes",
            "Content, copy, or marketing assets supplied by the customer",
          ],
        },
        {
          title: "Duration",
          items: ["30 days from written acceptance of final delivery"],
        },
      ],
    }),
    section("support", "Support Plan", 11, {
      groups: [
        {
          title: "Launch support",
          items: [
            "Go-live assistance across staging and production",
            "Priority response during the first 14 days after launch",
          ],
        },
        {
          title: "Bug fixing",
          items: [
            "Warranty-period defect remediation included",
            "Severity-based response targets agreed at kickoff",
          ],
        },
        {
          title: "Maintenance options",
          items: [
            "Optional monthly retainer available after warranty",
            "Separate statement of work for enhancements",
          ],
        },
      ],
    }),
    section("acceptance_criteria", "Acceptance Criteria", 12, {
      paragraphs: [
        "The customer accepts delivery when the following are demonstrably true in staging (and production after cutover).",
      ],
      bullets: [
        "All Included features in this Proposal are functionally complete",
        "Primary user journeys pass an agreed acceptance checklist",
        "Authentication, permissions, and data integrity behave as specified",
        "Deployment to staging succeeds with documented runbooks",
        "Known severity-1 defects are resolved or waived in writing",
        "Source code and documentation are delivered to the customer",
      ],
    }),
  ];

  return {
    title: `Software Proposal — ${name}`,
    sections,
    pricing,
  };
}

function buildWeeklyPlan(blueprint: BlueprintPayload, totalWeeks: number) {
  const phases = blueprint.roadmap?.phases ?? [];
  const groups: Array<{ title: string; items: string[] }> = [];
  let week = 1;

  for (const phase of phases) {
    for (let i = 0; i < phase.durationWeeks; i += 1) {
      if (week > totalWeeks + 2) break;
      groups.push({
        title: `Week ${week}`,
        items: [
          i === 0
            ? `Begin ${phase.name}: ${phase.deliverables[0] ?? "core delivery"}`
            : `Continue ${phase.name} — ${phase.deliverables[Math.min(i, phase.deliverables.length - 1)] ?? "execution"}`,
        ],
      });
      week += 1;
    }
  }

  if (groups.length === 0) {
    return [
      {
        title: "Week 1–2",
        items: ["Foundation, design system, and architecture setup"],
      },
      {
        title: "Week 3–6",
        items: ["Core product delivery against P0 features"],
      },
      {
        title: "Week 7–8",
        items: ["Hardening, QA, and launch preparation"],
      },
    ];
  }

  return groups;
}

function buildTeamTable(blueprint: BlueprintPayload) {
  const needsAi = aiModuleCount(blueprint) > 0;
  const rows = [
    { label: "Project Manager", value: "1 — delivery ownership & communication" },
    { label: "Frontend Engineer", value: "1–2 — product UI and client architecture" },
    { label: "Backend Engineer", value: "1–2 — APIs, data, and integrations" },
    { label: "UI Designer", value: "1 — experience system and visual polish" },
    { label: "QA Engineer", value: "1 — acceptance coverage and regression" },
    { label: "DevOps", value: "1 — environments, CI/CD, observability" },
  ];
  if (needsAi) {
    rows.push({
      label: "AI Engineer",
      value: "1 — model workflows, evals, and cost controls",
    });
  }
  return rows;
}
