/**
 * Portfolio Reviewer policy placeholders.
 * These are not facts. They must be replaced by an explicit reviewer decision.
 */
export const PORTFOLIO_POLICY = {
  marginFloorPctAt1000Customers: 60,
  freeTierCredits: 500,
  payingCustomerWindowDays: 90,
  priorityAdvanceThreshold: 30,
  supportFirstResponseMinutes: 60,
  source: "PLACEHOLDER — Portfolio Reviewer has not set policy",
  cycle: "2026-09-06",
} as const;

/** Prepaid credit packs. List prices keep a ≥60% gross-margin floor when FX is store-served
 * (upstream $0; infra ASSUMPTION ≤ $0.00001/uncached fetch). $9 / 10k credits = $0.0009/credit.
 * TEST Stripe checkout only. */
export const CREDIT_PACKS = [
  {
    id: "pack_10k",
    credits: 10_000,
    priceUsd: 9,
    kind: "ASSUMPTION" as const,
    note: "Prepaid builder pack. TEST checkout only. Derived from COGS + 60% margin floor.",
  },
  {
    id: "pack_100k",
    credits: 100_000,
    priceUsd: 49,
    kind: "ASSUMPTION" as const,
    note: "Volume pack. Not billed until Stage 13.",
  },
  {
    id: "pack_1m",
    credits: 1_000_000,
    priceUsd: 299,
    kind: "ASSUMPTION" as const,
    note: "Team pack. Not billed until Stage 13.",
  },
] as const;

export const TEAM_PLAN = {
  id: "team",
  monthlyUsd: 199,
  includedCredits: 500_000,
  kind: "ASSUMPTION" as const,
  note: "B2B expansion plan. Sales conversation optional above this.",
} as const;
