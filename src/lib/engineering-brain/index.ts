import type { BlueprintPayload } from "@/lib/brain/types";
import type { IntelligencePayload } from "@/lib/intelligence";
import { buildEmptyDecisionSlots, runCtoArbitration } from "./arbitration";
import type {
  EngineeringDecisionRecord,
  EngineeringDecisionSetPayload,
} from "./types";

export function blueprintVersionOf(blueprint: BlueprintPayload): string {
  // Blueprint has no explicit version field — derive a stable trace key.
  return `bp-${blueprint.projectId.slice(0, 8)}-${blueprint.status}`;
}

export function intelligenceVersionOf(
  intelligence: IntelligencePayload | null,
): string {
  if (!intelligence) return "intel-none";
  return `intel-v${intelligence.health.version}`;
}

export function createDraftDecisionSet(input: {
  id: string;
  projectId: string;
  version: number;
  blueprint: BlueprintPayload;
  intelligence: IntelligencePayload | null;
  previousDecisions?: EngineeringDecisionRecord[];
}): EngineeringDecisionSetPayload {
  const blueprintVersion = blueprintVersionOf(input.blueprint);
  const intelligenceVersion = intelligenceVersionOf(input.intelligence);
  const createdAt = new Date().toISOString();

  const slots = buildEmptyDecisionSlots({
    blueprintVersion,
    intelligenceVersion,
    createdAt,
  }).map((slot) => {
    const prior = input.previousDecisions?.find(
      (d) => d.architectId === slot.architectId && d.decision,
    );
    if (!prior) {
      return {
        ...slot,
        id: crypto.randomUUID(),
      };
    }
    return {
      ...slot,
      id: crypto.randomUUID(),
      decision: prior.decision,
      optionsConsidered: prior.optionsConsidered,
      rationale: prior.rationale,
      status: "draft" as const,
      supersedes: prior.id,
    };
  });

  return {
    id: input.id,
    projectId: input.projectId,
    version: input.version,
    status: "draft",
    blueprintVersion,
    intelligenceVersion,
    decisions: slots,
    arbitration: null,
    createdAt,
    updatedAt: createdAt,
    approvedAt: null,
  };
}

export function applyArbitration(
  set: EngineeringDecisionSetPayload,
): EngineeringDecisionSetPayload {
  const arbitration = runCtoArbitration(set.decisions);
  return {
    ...set,
    arbitration,
    status: set.status === "approved" ? set.status : "reviewed",
    updatedAt: new Date().toISOString(),
  };
}

export { runCtoArbitration, buildEmptyDecisionSlots };
export * from "./types";
