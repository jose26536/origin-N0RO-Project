import { enabledArchitects } from "../registry";
import type {
  ArchitectDefinition,
  DecisionSource,
  EngineeringDecision,
} from "../types";

/**
 * Decision store scaffolding — empty reason slots only.
 * No technology, framework, or product choices.
 */
export function createEmptyDecisions(input: {
  sessionId: string;
  registry: ArchitectDefinition[];
  sources: DecisionSource[];
  previous?: EngineeringDecision[];
  createdAt: string;
}): EngineeringDecision[] {
  const architects = enabledArchitects(input.registry);
  const decisions: EngineeringDecision[] = architects.map((arch, index) => {
    const prior = input.previous?.find(
      (d) => d.architect === arch.id && d.status !== "archived",
    );
    return {
      id: `DEC-${String(index + 1).padStart(3, "0")}`,
      sessionId: input.sessionId,
      architect: arch.id,
      status: "draft" as const,
      reason:
        "Awaiting specialist architect sprint — infrastructure slot only",
      sources: [...input.sources],
      dependencies: [],
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
      approvedAt: null,
      supersedes: prior?.id ?? null,
      version: prior ? prior.version + 1 : 1,
    };
  });

  const byArchitect = new Map(decisions.map((d) => [d.architect, d.id]));
  for (const d of decisions) {
    const arch = architects.find((a) => a.id === d.architect);
    if (!arch) continue;
    d.dependencies = arch.dependencies
      .map((dep) => byArchitect.get(dep))
      .filter((id): id is string => Boolean(id));
  }

  return decisions;
}
