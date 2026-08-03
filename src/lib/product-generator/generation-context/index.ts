import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { CtoReviewDecision } from "@/lib/engineering/cto-review/types";
import type { BuildPlanPayload } from "@/lib/build-planner";

/**
 * Immutable generation context — generators may only read this object.
 * They must never fetch packages or redesign decisions themselves.
 */
export type GenerationContext = {
  readonly projectId: string;
  readonly startupName: string;
  readonly requirements: RequirementsPackagePayload;
  readonly useCases: UseCasesPackagePayload;
  readonly domainModel: DomainModelPackagePayload;
  readonly engineeringSession: EngineeringSessionPayload;
  readonly ctoReview: CtoReviewDecision;
  readonly buildPlan: BuildPlanPayload;
  readonly currentPhase: string;
  readonly metadata: {
    readonly createdAt: string;
    readonly contextChecksum: string;
    readonly actor: string;
  };
};

export function buildGenerationContext(input: {
  projectId: string;
  startupName: string;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
  buildPlan: BuildPlanPayload;
  currentPhase?: string;
  actor?: string;
}): GenerationContext {
  assertApproved(input);
  const createdAt = new Date().toISOString();
  const contextChecksum = checksumContext(input);
  return Object.freeze({
    projectId: input.projectId,
    startupName: input.startupName,
    requirements: input.requirements,
    useCases: input.useCases,
    domainModel: input.domainModel,
    engineeringSession: input.engineeringSession,
    ctoReview: input.ctoReview,
    buildPlan: input.buildPlan,
    currentPhase: input.currentPhase ?? input.buildPlan.phases[0]?.name ?? "kernel",
    metadata: Object.freeze({
      createdAt,
      contextChecksum,
      actor: input.actor ?? "product-generator",
    }),
  });
}

function assertApproved(input: {
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
  buildPlan: BuildPlanPayload;
}) {
  if (input.requirements.status !== "approved") {
    throw new Error("GenerationContext requires approved Requirements.");
  }
  if (input.useCases.status !== "approved") {
    throw new Error("GenerationContext requires approved Use Cases.");
  }
  if (input.domainModel.status !== "approved") {
    throw new Error("GenerationContext requires approved Domain Model.");
  }
  if (input.engineeringSession.status !== "approved") {
    throw new Error("GenerationContext requires approved Engineering Session.");
  }
  if (input.ctoReview.status !== "approved") {
    throw new Error("GenerationContext requires approved CTO Review.");
  }
  if (input.buildPlan.status !== "approved") {
    throw new Error("GenerationContext requires approved Build Plan.");
  }
}

export function checksumContext(input: {
  projectId: string;
  requirements: { id: string; version: number };
  useCases: { id: string; version: number };
  domainModel: { id: string; version: number };
  engineeringSession: { id: string; version: number };
  ctoReview: { id: string; version: number };
  buildPlan: { id: string; version: number };
}): string {
  const raw = [
    input.projectId,
    `req:${input.requirements.id}@${input.requirements.version}`,
    `uc:${input.useCases.id}@${input.useCases.version}`,
    `dm:${input.domainModel.id}@${input.domainModel.version}`,
    `eng:${input.engineeringSession.id}@${input.engineeringSession.version}`,
    `cto:${input.ctoReview.id}@${input.ctoReview.version}`,
    `bp:${input.buildPlan.id}@${input.buildPlan.version}`,
  ].join("|");
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `ctx${Math.abs(hash).toString(16)}`;
}
