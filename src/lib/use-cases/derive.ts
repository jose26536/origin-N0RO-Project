import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCase } from "./types";

/**
 * Deterministic: each Functional Requirement → exactly one primary Use Case.
 * All fields grounded in the requirement; never invents unrelated business logic.
 */
export function deriveUseCases(
  functional: FunctionalRequirement[],
): UseCase[] {
  return functional.map((req, index) => {
    const id = `UC-${String(index + 1).padStart(3, "0")}`;
    const primaryActor =
      req.actors.find((a) => !/^unknown$/i.test(a)) ?? "pending — actor unknown";
    const secondaryActors = req.actors.filter((a) => a !== primaryActor);

    return {
      id,
      name: req.title,
      description: req.description,
      primaryActor,
      secondaryActors,
      goal: `Achieve: ${req.title}`,
      businessValue: req.businessValue,
      trigger: req.triggers[0] ?? `User initiates ${req.title}`,
      preconditions: req.preconditions.length
        ? req.preconditions
        : ["pending — preconditions not stated on requirement"],
      mainSuccessFlow: buildMainFlow(req),
      alternativeFlows: [
        `Actor abandons ${req.title} before completion`,
        `Actor retries ${req.title} after a recoverable failure`,
      ],
      exceptions: [
        `Authorization failure while attempting ${req.title}`,
        `Validation failure on inputs for ${req.title}`,
      ],
      postConditions: req.postconditions.length
        ? req.postconditions
        : [`${req.title} outcome is recorded as specified`],
      businessRules: buildBusinessRules(req),
      dependencies: req.dependencies.map(
        (depId) =>
          functional.findIndex((f) => f.id === depId) >= 0
            ? `UC-${String(functional.findIndex((f) => f.id === depId) + 1).padStart(3, "0")}`
            : depId,
      ),
      acceptanceCriteria: req.acceptanceCriteria,
      relatedRequirements: [req.id],
      priority: req.priority,
      complexity: req.complexity,
      estimatedStoryPoints: req.estimatedStoryPoints,
    };
  });
}

function buildMainFlow(req: FunctionalRequirement): string[] {
  const actor =
    req.actors.find((a) => !/^unknown$/i.test(a)) ?? "Actor";
  return [
    `${actor} triggers: ${req.triggers[0] ?? req.title}`,
    `System validates preconditions for ${req.title}`,
    `System executes primary capability: ${req.title}`,
    `System applies business rules tied to ${req.id}`,
    `System confirms postconditions for ${req.title}`,
  ];
}

function buildBusinessRules(req: FunctionalRequirement): string[] {
  const rules = [
    `${req.id} must satisfy its acceptance criteria before marked complete`,
  ];
  if (req.priority === "P0") {
    rules.push(`${req.id} is P0 — failure blocks primary business journey`);
  }
  if (/auth|login|register|password/i.test(req.title + req.description)) {
    rules.push("Only permitted identities may complete authentication-related steps");
  }
  if (req.dependencies.length) {
    rules.push(
      `Dependent requirements must be available: ${req.dependencies.join(", ")}`,
    );
  }
  return rules;
}
