import type { RequirementsPackagePayload } from "@/lib/requirements";
import { analyzeUseCaseCoverage } from "./coverage";
import { deriveUseCases } from "./derive";
import { buildSystemFlows } from "./flows";
import { buildUserJourneyMap } from "./journey";
import { buildPermissionsMatrix } from "./permissions";
import { buildSequenceDiagrams } from "./sequences";
import { buildStateMachines } from "./state-machines";
import type { UseCasesPackagePayload } from "./types";
import { validateUseCasesPackage } from "./validation";

export function buildUseCasesPackage(input: {
  id: string;
  projectId: string;
  version: number;
  requirements: RequirementsPackagePayload;
  previous: UseCasesPackagePayload | null;
}): UseCasesPackagePayload {
  const createdAt = new Date().toISOString();
  const functional = input.requirements.functional ?? [];

  const useCases = deriveUseCases(functional);
  const systemFlows = buildSystemFlows(functional, useCases);
  const journey = buildUserJourneyMap(useCases);
  const stateMachines = buildStateMachines(functional);
  const permissions = buildPermissionsMatrix(useCases);
  const sequences = buildSequenceDiagrams(functional, useCases);
  const coverage = analyzeUseCaseCoverage(functional, useCases);
  const validation = validateUseCasesPackage({ useCases, systemFlows });

  const prevIds = new Set(input.previous?.useCases.map((u) => u.id) ?? []);
  const nextIds = new Set(useCases.map((u) => u.id));
  const addedUseCaseIds = [...nextIds].filter((id) => !prevIds.has(id));
  const removedUseCaseIds = [...prevIds].filter((id) => !nextIds.has(id));
  const changedUseCaseIds: string[] = [];
  if (input.previous) {
    for (const uc of useCases) {
      if (!prevIds.has(uc.id)) continue;
      const prior = input.previous.useCases.find((p) => p.id === uc.id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(uc)) {
        changedUseCaseIds.push(uc.id);
      }
    }
  }

  return {
    id: input.id,
    projectId: input.projectId,
    startupName: input.requirements.startupName,
    version: input.version,
    status: "draft",
    requirementsPackageId: input.requirements.id,
    requirementsPackageVersion: input.requirements.version,
    createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    useCases,
    systemFlows,
    journey,
    stateMachines,
    permissions,
    sequences,
    coverage,
    validation,
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(0, 40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated Use Cases Package v${input.version} from Requirements v${input.requirements.version}`
          : `Created Use Cases Package v${input.version} from Requirements v${input.requirements.version}`,
        createdAt,
      },
    ],
    diff: {
      fromVersion: input.previous?.version ?? null,
      toVersion: input.version,
      summary: input.previous
        ? `v${input.previous.version} → v${input.version}: +${addedUseCaseIds.length} / −${removedUseCaseIds.length} / ~${changedUseCaseIds.length}`
        : `Initial Use Cases Package v${input.version} with ${useCases.length} use case(s)`,
      addedUseCaseIds,
      removedUseCaseIds,
      changedUseCaseIds,
    },
  };
}

export * from "./types";
export { deriveUseCases } from "./derive";
export { buildSystemFlows } from "./flows";
export { buildUserJourneyMap } from "./journey";
export { buildStateMachines } from "./state-machines";
export { buildPermissionsMatrix } from "./permissions";
export { buildSequenceDiagrams } from "./sequences";
export { analyzeUseCaseCoverage } from "./coverage";
export { validateUseCasesPackage } from "./validation";
