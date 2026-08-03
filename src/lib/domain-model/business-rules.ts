import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCase } from "@/lib/use-cases";
import type { DomainBusinessRule, DomainEntity } from "./types";

/**
 * Extract business rules only from requirement/use-case text — never invent.
 */
export function extractBusinessRules(
  functional: FunctionalRequirement[],
  useCases: UseCase[],
  entities: DomainEntity[],
): DomainBusinessRule[] {
  const rules: DomainBusinessRule[] = [];
  let i = 1;

  for (const uc of useCases) {
    for (const statement of uc.businessRules) {
      if (!statement.trim()) continue;
      const relatedEntityIds = entities
        .filter((e) => e.relatedUseCases.includes(uc.id))
        .map((e) => e.id);
      const id = `RULE-${String(i).padStart(3, "0")}`;
      rules.push({
        id,
        statement,
        relatedRequirements: [...uc.relatedRequirements],
        relatedUseCases: [uc.id],
        relatedEntityIds,
      });
      for (const ent of entities) {
        if (relatedEntityIds.includes(ent.id)) {
          ent.businessRuleIds.push(id);
        }
      }
      i += 1;
    }
  }

  for (const req of functional) {
    for (const criterion of req.acceptanceCriteria) {
      if (/^pending/i.test(criterion)) continue;
      if (!/\bmust\b|\bcannot\b|\brequired\b|\bonly\b/i.test(criterion)) {
        continue;
      }
      const relatedEntityIds = entities
        .filter((e) => e.relatedRequirements.includes(req.id))
        .map((e) => e.id);
      const relatedUseCases = useCases
        .filter((u) => u.relatedRequirements.includes(req.id))
        .map((u) => u.id);
      const id = `RULE-${String(i).padStart(3, "0")}`;
      rules.push({
        id,
        statement: criterion,
        relatedRequirements: [req.id],
        relatedUseCases,
        relatedEntityIds,
      });
      for (const ent of entities) {
        if (relatedEntityIds.includes(ent.id)) {
          ent.businessRuleIds.push(id);
        }
      }
      i += 1;
    }
  }

  // Deduplicate by normalized statement
  const seen = new Set<string>();
  return rules.filter((r) => {
    const key = r.statement.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
