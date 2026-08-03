import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import { extractBusinessRules } from "./business-rules";
import { buildBoundedContexts, buildContextMap } from "./contexts";
import { discoverEntities } from "./entities";
import { buildErDiagramMermaid } from "./er-diagram";
import {
  discoverCommands,
  discoverDomainEvents,
  discoverQueries,
} from "./messaging";
import { buildRelationships } from "./relationships";
import type { DomainModelPackagePayload } from "./types";
import {
  analyzeDomainCoverage,
  validateDomainModel,
} from "./validation";

export function buildDomainModelPackage(input: {
  id: string;
  projectId: string;
  version: number;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  previous: DomainModelPackagePayload | null;
}): DomainModelPackagePayload {
  const createdAt = new Date().toISOString();
  const functional = input.requirements.functional ?? [];
  const useCases = input.useCases.useCases ?? [];

  const entities = discoverEntities(functional, useCases);
  const relationships = buildRelationships(entities);
  const businessRules = extractBusinessRules(functional, useCases, entities);
  const events = discoverDomainEvents(useCases, entities);
  const commands = discoverCommands(useCases, entities);
  const queries = discoverQueries(useCases, entities);
  const { contexts, modules } = buildBoundedContexts(entities, useCases);
  const contextMap = buildContextMap(
    contexts,
    events,
    commands,
    queries,
    entities,
  );
  const erDiagramMermaid = buildErDiagramMermaid(entities, relationships);
  const validation = validateDomainModel({
    entities,
    relationships,
    businessRules,
    functional,
    useCases,
  });
  const coverage = analyzeDomainCoverage({
    functional,
    useCases,
    entities,
  });

  const prevIds = new Set(input.previous?.entities.map((e) => e.id) ?? []);
  const nextIds = new Set(entities.map((e) => e.id));
  const addedEntityIds = [...nextIds].filter((id) => !prevIds.has(id));
  const removedEntityIds = [...prevIds].filter((id) => !nextIds.has(id));
  const changedEntityIds: string[] = [];
  if (input.previous) {
    for (const ent of entities) {
      if (!prevIds.has(ent.id)) continue;
      const prior = input.previous.entities.find((p) => p.id === ent.id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(ent)) {
        changedEntityIds.push(ent.id);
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
    useCasesPackageId: input.useCases.id,
    useCasesPackageVersion: input.useCases.version,
    createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    entities,
    relationships,
    businessRules,
    events,
    commands,
    queries,
    boundedContexts: contexts,
    contextMap,
    modules,
    erDiagramMermaid,
    validation,
    coverage,
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(0, 40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated Domain Model v${input.version} from Requirements v${input.requirements.version} + Use Cases v${input.useCases.version}`
          : `Created Domain Model v${input.version} from Requirements v${input.requirements.version} + Use Cases v${input.useCases.version}`,
        createdAt,
      },
    ],
    diff: {
      fromVersion: input.previous?.version ?? null,
      toVersion: input.version,
      summary: input.previous
        ? `v${input.previous.version} → v${input.version}: +${addedEntityIds.length} / −${removedEntityIds.length} / ~${changedEntityIds.length}`
        : `Initial Domain Model v${input.version} with ${entities.length} entity artifact(s)`,
      addedEntityIds,
      removedEntityIds,
      changedEntityIds,
    },
  };
}

export * from "./types";
export { discoverEntities } from "./entities";
export { buildRelationships } from "./relationships";
export { extractBusinessRules } from "./business-rules";
export {
  discoverDomainEvents,
  discoverCommands,
  discoverQueries,
} from "./messaging";
export { buildBoundedContexts, buildContextMap } from "./contexts";
export { buildErDiagramMermaid } from "./er-diagram";
export { validateDomainModel, analyzeDomainCoverage } from "./validation";
