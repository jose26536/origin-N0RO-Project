import { openArbitrationsFromConflicts } from "../approval";
import { appendAudit } from "../audit";
import { detectConflicts } from "../conflicts";
import { createEmptyDecisions } from "../decisions";
import { buildDependencyGraph } from "../graph";
import { appendHistory } from "../history";
import { buildDefaultRegistry } from "../registry";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "../types";
import { validateEngineeringSession } from "../validators";
import { diffSessions } from "../versioning";
import { ALLOWED_TRANSITIONS } from "../workflow";

export function buildEngineeringSession(input: {
  id: string;
  projectId: string;
  version: number;
  domainModel: DomainModelPackagePayload;
  previous: EngineeringSessionPayload | null;
}): EngineeringSessionPayload {
  const createdAt = new Date().toISOString();
  const registry = buildDefaultRegistry();
  const sources = [
    {
      kind: "domain_model" as const,
      ref: `${input.domainModel.id}@v${input.domainModel.version}`,
    },
  ];

  const decisions = createEmptyDecisions({
    sessionId: input.id,
    registry,
    sources,
    previous: input.previous?.decisions,
    createdAt,
  });

  const dependencyGraph = buildDependencyGraph(registry);
  const conflicts = detectConflicts({ registry, decisions });
  const arbitrations = openArbitrationsFromConflicts(
    conflicts,
    input.previous?.arbitrations.filter((a) => a.status === "open") ?? [],
  );

  let audit = appendAudit([], {
    action: "created",
    actor: "engineering-brain",
    targetType: "session",
    targetId: input.id,
    note: `Opened Engineering Session v${input.version} on Domain Model v${input.domainModel.version}`,
    createdAt,
  });

  const history = appendHistory(input.previous?.history ?? [], {
    action: input.previous ? "regenerated" : "opened",
    note: input.previous
      ? `Regenerated session v${input.version} from Domain Model v${input.domainModel.version}`
      : `Opened session v${input.version} from Domain Model v${input.domainModel.version}`,
    createdAt,
  });

  const base: EngineeringSessionPayload = {
    id: input.id,
    projectId: input.projectId,
    startupName: input.domainModel.startupName,
    version: input.version,
    status: "draft",
    domainModelPackageId: input.domainModel.id,
    domainModelVersion: input.domainModel.version,
    createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    registry,
    registryVersion: input.previous?.registryVersion ?? 1,
    decisions,
    dependencyGraph,
    workflow: { allowedTransitions: ALLOWED_TRANSITIONS },
    conflicts,
    arbitrations,
    comments: input.previous?.comments ?? [],
    audit,
    history,
    diff: diffSessions(input.previous, {
      version: input.version,
      decisions,
      registry,
      registryVersion: input.previous?.registryVersion ?? 1,
    }),
    validation: [],
    softwareArchitecture: input.previous?.softwareArchitecture ?? null,
    backendArchitecture: input.previous?.backendArchitecture ?? null,
    databaseArchitecture: input.previous?.databaseArchitecture ?? null,
    apiArchitecture: input.previous?.apiArchitecture ?? null,
    securityArchitecture: input.previous?.securityArchitecture ?? null,
    performanceArchitecture: input.previous?.performanceArchitecture ?? null,
    scalabilityArchitecture: input.previous?.scalabilityArchitecture ?? null,
    ctoReview: input.previous?.ctoReview ?? null,
  };

  base.validation = validateEngineeringSession(base, {
    domainModelApproved: input.domainModel.status === "approved",
  });

  if (base.validation.some((v) => v.severity === "error")) {
    audit = appendAudit(base.audit, {
      action: "updated",
      actor: "engineering-brain",
      targetType: "session",
      targetId: input.id,
      note: `Validation reported ${base.validation.filter((v) => v.severity === "error").length} error(s)`,
      createdAt,
    });
    base.audit = audit;
  }

  return base;
}
