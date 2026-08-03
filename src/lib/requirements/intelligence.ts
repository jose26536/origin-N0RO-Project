import { computeCompletenessScore } from "./completeness";
import { detectRequirementConflicts } from "./conflicts";
import { analyzeCoverage } from "./coverage";
import { buildRequirementDependencyGraph } from "./dependency-graph";
import {
  enrichAllFunctional,
  enrichNonFunctionalRequirement,
} from "./enrichment";
import { analyzeGaps } from "./gap-analysis";
import type {
  FunctionalRequirement,
  NonFunctionalRequirement,
  RequirementsIntelligence,
  RequirementsPackagePayload,
} from "./types";

type SeedFunctional = Parameters<typeof enrichAllFunctional>[0][number];

export function enrichPackageRequirements(input: {
  functional: SeedFunctional[];
  nonFunctional: Array<
    Omit<
      NonFunctionalRequirement,
      | "metric"
      | "target"
      | "measurementMethod"
      | "risk"
      | "riskFactors"
      | "validationMethod"
      | "owner"
      | "monitoringStrategy"
    > & { measurableTarget?: string; target?: string }
  >;
}): {
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
} {
  return {
    functional: enrichAllFunctional(input.functional),
    nonFunctional: input.nonFunctional.map((r) =>
      enrichNonFunctionalRequirement(r),
    ),
  };
}

export function runRequirementsIntelligence(
  pkg: Pick<
    RequirementsPackagePayload,
    | "functional"
    | "nonFunctional"
    | "businessConstraints"
    | "technicalConstraints"
    | "assumptions"
    | "sourceInventory"
    | "traceability"
  >,
): RequirementsIntelligence {
  const dependencyGraph = buildRequirementDependencyGraph(
    pkg.functional,
    pkg.nonFunctional,
  );
  const conflicts = detectRequirementConflicts(
    pkg.functional,
    pkg.nonFunctional,
  );
  const coverage = analyzeCoverage({
    functional: pkg.functional,
    nonFunctional: pkg.nonFunctional,
    businessConstraints: pkg.businessConstraints,
    technicalConstraints: pkg.technicalConstraints,
    assumptions: pkg.assumptions,
  });
  const completeness = computeCompletenessScore({
    functional: pkg.functional,
    nonFunctional: pkg.nonFunctional,
    coverage,
    conflicts,
    traceability: pkg.traceability,
  });
  const gaps = analyzeGaps({
    functional: pkg.functional,
    nonFunctional: pkg.nonFunctional,
    sourceInventory: pkg.sourceInventory,
  });

  return {
    dependencyGraph,
    conflicts,
    coverage,
    completeness,
    gaps,
    enrichedAt: new Date().toISOString(),
  };
}

export function applyIntelligenceToPackage(
  pkg: RequirementsPackagePayload,
): RequirementsPackagePayload {
  const intelligence = runRequirementsIntelligence(pkg);
  const priorScore = pkg.intelligence?.completeness.score;
  const enrichmentRequiresRereview =
    pkg.status === "approved" ||
    (priorScore != null &&
      Math.abs(priorScore - intelligence.completeness.score) >= 8);

  return {
    ...pkg,
    intelligence,
    enrichmentRequiresRereview,
    updatedAt: new Date().toISOString(),
  };
}
