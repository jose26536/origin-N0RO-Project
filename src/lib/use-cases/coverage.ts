import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCase, UseCaseCoverage } from "./types";

export function analyzeUseCaseCoverage(
  functional: FunctionalRequirement[],
  useCases: UseCase[],
): UseCaseCoverage {
  const covered = new Set<string>();
  for (const uc of useCases) {
    for (const id of uc.relatedRequirements) covered.add(id);
  }

  const coveredRequirementIds = functional
    .map((r) => r.id)
    .filter((id) => covered.has(id));
  const uncoveredRequirementIds = functional
    .map((r) => r.id)
    .filter((id) => !covered.has(id));

  const coveragePercent =
    functional.length === 0
      ? 100
      : Math.round((coveredRequirementIds.length / functional.length) * 100);

  return { coveredRequirementIds, uncoveredRequirementIds, coveragePercent };
}
