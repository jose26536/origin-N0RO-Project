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

/** Credit packs for Stage 8 commerce design. Not live — no Stripe charges this cycle. */
export const CREDIT_PACKS = [
  {
    id: "pack_10k",
    credits: 10_000,
    priceUsd: 9,
    kind: "ASSUMPTION" as const,
    note: "Self-serve builder pack. Not billed until Stage 13.",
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
