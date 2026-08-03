import type {
  CompletenessScore,
  CoverageAnalysis,
  FunctionalRequirement,
  NonFunctionalRequirement,
  RequirementConflict,
  TraceabilityMatrix,
} from "./types";

export function computeCompletenessScore(input: {
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
  coverage: CoverageAnalysis;
  conflicts: RequirementConflict[];
  traceability: TraceabilityMatrix;
}): CompletenessScore {
  const factors: CompletenessScore["factors"] = [];

  const coverageValue = input.coverage.overallPercent;
  push(factors, "coverage", "Coverage", 0.25, coverageValue, "Overall category coverage");

  const conflictPenalty = Math.min(input.conflicts.length * 8, 60);
  const conflictValue = Math.max(0, 100 - conflictPenalty);
  push(
    factors,
    "conflicts",
    "Conflicts",
    0.2,
    conflictValue,
    `${input.conflicts.length} open conflict(s); −${conflictPenalty} from clean score`,
  );

  const missingInfo = countMissingInfo(input.functional, input.nonFunctional);
  const totalSlots = Math.max(
    input.functional.length * 4 + input.nonFunctional.length * 3,
    1,
  );
  const missingValue = Math.round(
    (1 - Math.min(missingInfo, totalSlots) / totalSlots) * 100,
  );
  push(
    factors,
    "missing",
    "Missing information",
    0.2,
    missingValue,
    `${missingInfo} pending/unknown field(s) across requirements`,
  );

  const acceptanceValue = acceptanceQuality(input.functional);
  push(
    factors,
    "acceptance",
    "Acceptance quality",
    0.2,
    acceptanceValue,
    "Share of FRs with ≥2 concrete acceptance criteria",
  );

  const depValue = dependencyQuality(input.functional);
  push(
    factors,
    "dependencies",
    "Dependencies",
    0.15,
    depValue,
    "Share of FRs with resolved dependency lists (including explicitly empty)",
  );

  const score = Math.round(
    factors.reduce((s, f) => s + f.contribution, 0),
  );

  return { score: Math.max(0, Math.min(100, score)), factors };
}

function push(
  factors: CompletenessScore["factors"],
  key: string,
  label: string,
  weight: number,
  value: number,
  note: string,
) {
  factors.push({
    key,
    label,
    weight,
    value,
    contribution: Math.round(value * weight),
    note,
  });
}

function countMissingInfo(
  functional: FunctionalRequirement[],
  nonFunctional: NonFunctionalRequirement[],
): number {
  let n = 0;
  for (const r of functional) {
    if (/^unknown|^pending/i.test(r.businessValue)) n++;
    if (r.complexity === "unknown") n++;
    if (r.actors.includes("unknown")) n++;
    if (r.acceptanceCriteria.some((c) => /^pending/i.test(c))) n++;
    if (r.estimatedStoryPoints === "unknown") n++;
  }
  for (const r of nonFunctional) {
    if (!/\d/.test(r.measurableTarget)) n++;
    if (/^pending/i.test(r.metric)) n++;
    if (/^pending/i.test(r.owner)) n++;
  }
  return n;
}

function acceptanceQuality(functional: FunctionalRequirement[]): number {
  if (functional.length === 0) return 0;
  const good = functional.filter(
    (r) =>
      r.acceptanceCriteria.filter((c) => !/^pending/i.test(c)).length >= 2,
  ).length;
  return Math.round((good / functional.length) * 100);
}

function dependencyQuality(functional: FunctionalRequirement[]): number {
  if (functional.length === 0) return 100;
  // All enriched FRs have a dependencies array (possibly empty) — that counts as resolved.
  // Penalize only if array contains dangling refs (handled as conflicts); here we reward explicit lists.
  const resolved = functional.filter((r) => Array.isArray(r.dependencies)).length;
  return Math.round((resolved / functional.length) * 100);
}
