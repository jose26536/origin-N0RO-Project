import type { PricingEngineInput, PricingEngineResult, PricingLineItem } from "./types";

/**
 * Configurable fixed-price rules for N0RO proposals.
 * All monetary values are EUR unless overridden by env.
 */
export const PRICING_CONFIG = {
  currency: process.env.PROPOSAL_CURRENCY?.trim() || "EUR",
  taxRate: Number(process.env.PROPOSAL_TAX_RATE ?? "0.20"),
  depositPercent: Number(process.env.PROPOSAL_DEPOSIT_PERCENT ?? "0.30"),

  baseEngagement: 18000,

  perFeature: {
    p0: 4200,
    p1: 2800,
    p2: 1400,
    default: 2400,
  },

  complexityMultiplier: {
    // applied to (base + features)
    low: 0.9,
    medium: 1.0,
    high: 1.25,
  },

  perIntegration: 2200,
  perAiModule: 5500,
  perPlatform: 3500,

  timelinePremium: {
    // multiplier when timeline is aggressive
    asap: 1.18,
    oneMonth: 1.1,
    twoMonths: 1.0,
    flexible: 0.95,
  },

  riskPremium: {
    low: 0,
    medium: 0.06,
    high: 0.12,
  },

  categoryShares: {
    development: 0.42,
    design: 0.14,
    testing: 0.12,
    deployment: 0.08,
    projectManagement: 0.14,
    support: 0.1,
  },

  roundTo: 100,
} as const;

function roundMoney(value: number): number {
  const step = PRICING_CONFIG.roundTo;
  return Math.round(value / step) * step;
}

export function calculateProposalPrice(
  input: PricingEngineInput,
): PricingEngineResult {
  const featureCost = input.featureCount * PRICING_CONFIG.perFeature.default;
  const integrationCost = input.integrationCount * PRICING_CONFIG.perIntegration;
  const aiCost = input.aiModuleCount * PRICING_CONFIG.perAiModule;
  const platformCost = Math.max(input.platformCount, 1) * PRICING_CONFIG.perPlatform;

  const complexity =
    input.complexityScore <= 0.4
      ? "low"
      : input.complexityScore >= 0.75
        ? "high"
        : "medium";

  const complexityMultiplier =
    PRICING_CONFIG.complexityMultiplier[complexity] *
    (0.85 + input.complexityScore * 0.35);

  const core =
    (PRICING_CONFIG.baseEngagement + featureCost) * complexityMultiplier;

  const variable = integrationCost + aiCost + platformCost;
  const beforeRisk = (core + variable) * input.timelineFactor;
  const withRisk =
    beforeRisk * (1 + PRICING_CONFIG.riskPremium[input.riskLevel]);

  const subtotal = roundMoney(withRisk);

  const shares = PRICING_CONFIG.categoryShares;
  const breakdown: PricingLineItem[] = [
    {
      key: "development",
      label: "Development",
      amount: roundMoney(subtotal * shares.development),
    },
    {
      key: "design",
      label: "Design",
      amount: roundMoney(subtotal * shares.design),
    },
    {
      key: "testing",
      label: "Testing",
      amount: roundMoney(subtotal * shares.testing),
    },
    {
      key: "deployment",
      label: "Deployment",
      amount: roundMoney(subtotal * shares.deployment),
    },
    {
      key: "project_management",
      label: "Project Management",
      amount: roundMoney(subtotal * shares.projectManagement),
    },
    {
      key: "support",
      label: "Support",
      amount: roundMoney(subtotal * shares.support),
    },
  ];

  // Adjust rounding drift on development line
  const breakdownSum = breakdown.reduce((sum, row) => sum + row.amount, 0);
  const drift = subtotal - breakdownSum;
  if (drift !== 0) {
    breakdown[0].amount += drift;
  }

  const taxRate = PRICING_CONFIG.taxRate;
  const taxAmount = roundMoney(subtotal * taxRate);
  const total = subtotal + taxAmount;
  const depositPercent = PRICING_CONFIG.depositPercent;
  const depositAmount = roundMoney(total * depositPercent);
  const remainingBalance = total - depositAmount;

  return {
    currency: PRICING_CONFIG.currency,
    featureCount: input.featureCount,
    complexityScore: input.complexityScore,
    integrationCount: input.integrationCount,
    aiModuleCount: input.aiModuleCount,
    platformCount: input.platformCount,
    timelineFactor: input.timelineFactor,
    riskLevel: input.riskLevel,
    breakdown,
    subtotal,
    taxRate,
    taxAmount,
    depositPercent,
    depositAmount,
    remainingBalance,
    total,
  };
}

export function recalculateFromSubtotal(params: {
  subtotal: number;
  currency?: string;
  taxRate?: number;
  depositPercent?: number;
  meta: Omit<
    PricingEngineResult,
    | "breakdown"
    | "subtotal"
    | "taxRate"
    | "taxAmount"
    | "depositPercent"
    | "depositAmount"
    | "remainingBalance"
    | "total"
    | "currency"
  > & { breakdown?: PricingLineItem[] };
}): PricingEngineResult {
  const subtotal = roundMoney(params.subtotal);
  const taxRate = params.taxRate ?? PRICING_CONFIG.taxRate;
  const depositPercent = params.depositPercent ?? PRICING_CONFIG.depositPercent;
  const taxAmount = roundMoney(subtotal * taxRate);
  const total = subtotal + taxAmount;
  const depositAmount = roundMoney(total * depositPercent);

  const shares = PRICING_CONFIG.categoryShares;
  const breakdown =
    params.meta.breakdown ??
    ([
      {
        key: "development",
        label: "Development",
        amount: roundMoney(subtotal * shares.development),
      },
      {
        key: "design",
        label: "Design",
        amount: roundMoney(subtotal * shares.design),
      },
      {
        key: "testing",
        label: "Testing",
        amount: roundMoney(subtotal * shares.testing),
      },
      {
        key: "deployment",
        label: "Deployment",
        amount: roundMoney(subtotal * shares.deployment),
      },
      {
        key: "project_management",
        label: "Project Management",
        amount: roundMoney(subtotal * shares.projectManagement),
      },
      {
        key: "support",
        label: "Support",
        amount: roundMoney(subtotal * shares.support),
      },
    ] satisfies PricingLineItem[]);

  return {
    currency: params.currency ?? PRICING_CONFIG.currency,
    featureCount: params.meta.featureCount,
    complexityScore: params.meta.complexityScore,
    integrationCount: params.meta.integrationCount,
    aiModuleCount: params.meta.aiModuleCount,
    platformCount: params.meta.platformCount,
    timelineFactor: params.meta.timelineFactor,
    riskLevel: params.meta.riskLevel,
    breakdown,
    subtotal,
    taxRate,
    taxAmount,
    depositPercent,
    depositAmount,
    remainingBalance: total - depositAmount,
    total,
  };
}
