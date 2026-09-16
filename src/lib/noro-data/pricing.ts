import type { EvidenceKind } from "./types";

/**
 * Configurable commercial policy. Numbers are ASSUMPTION derived from prepaid
 * pack list prices ($9 / 10k credits = $0.0009/credit) and a 60% gross-margin
 * floor. They are not market-validated willingness-to-pay.
 */
export const PRICING_POLICY = {
  creditValueUsd: 0.0009,
  marginFloorPct: 60,
  infraAllowanceUsd: 0.00001,
  riskBufferUsd: 0.00001,
  maxCreditsPerRequest: 50_000,
  kind: "ASSUMPTION" as EvidenceKind,
  note: "CONFIGURABLE. $9/10k pack list and 60% floor. Not market-validated.",
  volumeDiscounts: [
    { packId: "pack_10k", credits: 10_000, priceUsd: 9, usdPerCredit: 0.0009 },
    { packId: "pack_100k", credits: 100_000, priceUsd: 49, usdPerCredit: 0.00049 },
    { packId: "pack_1m", credits: 1_000_000, priceUsd: 299, usdPerCredit: 0.000299 },
  ],
  enterprise: "Custom pricing later. Not offered in this loop.",
  layers: {
    RAW_DATA: 1,
    ENRICHED_DATA: 1,
    INTELLIGENCE: 1,
    COMPOSITE_SEARCH: 1,
    WATCHLIST_REFRESH: 1,
  },
  layerNote:
    "Configurable ASSUMPTIONS. Intelligence is billed separately from raw retrieval. STORE_HIT is not free — NORO created value via storage, joins, history, and ranking. Not market-validated WTP.",
} as const;

export type CostQuote = {
  providerCostUsd: number;
  infraUsd: number;
  riskBufferUsd: number;
  marginFloorPct: number;
  minRevenueUsd: number;
  credits: number;
  catalogCredits: number;
  revenueEquivalentUsd: number;
  estimatedGrossMargin: number | null;
  negativeMargin: boolean;
  kind: EvidenceKind;
  note: string;
};

export function quoteAcquisition(opts: {
  catalogCredits: number;
  estimatedProviderCostUsd: number;
  policy?: typeof PRICING_POLICY;
}): CostQuote {
  const policy = opts.policy ?? PRICING_POLICY;
  const providerCostUsd = Math.max(0, opts.estimatedProviderCostUsd);
  const infraUsd = policy.infraAllowanceUsd;
  const riskBufferUsd = policy.riskBufferUsd;
  const floor = policy.marginFloorPct / 100;
  const covered = providerCostUsd + infraUsd + riskBufferUsd;
  const minRevenueUsd = floor >= 1 ? covered : covered / Math.max(1 - floor, 0.01);
  const economicsCredits = Math.max(1, Math.ceil(minRevenueUsd / policy.creditValueUsd - 1e-12));
  const uncapped = Math.max(opts.catalogCredits, economicsCredits);
  const credits = Math.min(uncapped, policy.maxCreditsPerRequest);
  const revenueEquivalentUsd = credits * policy.creditValueUsd;
  const belowFloor =
    revenueEquivalentUsd > 0 &&
    (revenueEquivalentUsd - covered) / revenueEquivalentUsd + 1e-12 < policy.marginFloorPct / 100;
  const negativeMargin =
    uncapped > policy.maxCreditsPerRequest ||
    revenueEquivalentUsd + 1e-12 < covered ||
    belowFloor;
  const estimatedGrossMargin =
    revenueEquivalentUsd <= 0 ? null : (revenueEquivalentUsd - covered) / revenueEquivalentUsd;
  return {
    providerCostUsd,
    infraUsd,
    riskBufferUsd,
    marginFloorPct: policy.marginFloorPct,
    minRevenueUsd,
    credits,
    catalogCredits: opts.catalogCredits,
    revenueEquivalentUsd,
    estimatedGrossMargin,
    negativeMargin,
    kind: policy.kind,
    note: policy.note,
  };
}
