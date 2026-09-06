import type { ScoreAxes } from "./types";

/**
 * Stage 3 priority formula (v2). Weights are a starting proposal, not fact.
 * Portfolio Reviewer may reweight; changes must be logged in the decision table.
 *
 * Priority = (Demand×2 + Margin×2 + StrategicFit×1 + Defensibility×1 + Synergy
 *           + Proofability×1.5 − TimeToRevenue_weeks×0.5)
 *          − (BuildDifficulty×1 + MaintenanceRisk×1 + RedistributionRisk×2
 *           + UpstreamDependencyRisk×1.5)
 */
export const SCORE_WEIGHTS = {
  demand: 2,
  margin: 2,
  strategicFit: 1,
  defensibility: 1,
  synergy: 1,
  proofability: 1.5,
  timeToRevenueWeeks: 0.5,
  buildDifficulty: 1,
  maintenanceRisk: 1,
  redistributionRisk: 2,
  upstreamDependencyRisk: 1.5,
  loggedBy: "cycle-2026-09-06 default",
  reason: "v2 loop starting proposal — Portfolio Reviewer has not reweighted",
} as const;

export function computePriority(axes: ScoreAxes): number {
  const positive =
    axes.demand * SCORE_WEIGHTS.demand +
    axes.margin * SCORE_WEIGHTS.margin +
    axes.strategicFit * SCORE_WEIGHTS.strategicFit +
    axes.defensibility * SCORE_WEIGHTS.defensibility +
    axes.synergy * SCORE_WEIGHTS.synergy +
    axes.proofability * SCORE_WEIGHTS.proofability -
    axes.timeToRevenueWeeks * SCORE_WEIGHTS.timeToRevenueWeeks;

  const negative =
    axes.buildDifficulty * SCORE_WEIGHTS.buildDifficulty +
    axes.maintenanceRisk * SCORE_WEIGHTS.maintenanceRisk +
    axes.redistributionRisk * SCORE_WEIGHTS.redistributionRisk +
    axes.upstreamDependencyRisk * SCORE_WEIGHTS.upstreamDependencyRisk;

  return Math.round((positive - negative) * 10) / 10;
}
