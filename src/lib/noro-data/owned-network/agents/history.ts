import type { KnowledgeStore } from "../../intelligence";
import type { CanonicalCompany } from "../types";

export function refreshHistory(knowledge: KnowledgeStore, company: CanonicalCompany) {
  const sourceCount = knowledge.history(company.id, "source_count");
  if (sourceCount.length >= 2) {
    knowledge.computeSignal(company.id, "source_count");
  }
  const profile = knowledge.history(company.id, "profile_hash");
  if (profile.length >= 2) {
    knowledge.computeSignal(company.id, "profile_hash");
  }
}
