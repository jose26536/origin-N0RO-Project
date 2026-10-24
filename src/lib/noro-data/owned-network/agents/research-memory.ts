import { randomUUID } from "node:crypto";
import type { NoroDataStore } from "../../store";
import { serializeLeadWrite } from "../../leads/icp";

const KEY = "intelligence:research-outcomes:v1";
export type ResearchOutcome = { id: string; kind: "research_completed"; matched: number; evidenceCount: number; observedAt: string };
export async function researchMemory(store: NoroDataStore, accountId: string): Promise<ResearchOutcome[]> {
  const row = await store.getIdempotentResponse(accountId, KEY);
  return Array.isArray(row?.outcomes) ? structuredClone(row.outcomes as ResearchOutcome[]) : [];
}
/** Called only after the research runtime has actually completed. Stores no paid contact payloads. */
export async function recordResearchOutcome(store: NoroDataStore, accountId: string, outcome: Omit<ResearchOutcome, "id">) {
  return serializeLeadWrite(accountId, async () => {
    if (!await store.getAccount(accountId)) throw new Error("account_not_found");
    const row = { ...outcome, id: randomUUID() };
    const previous = await researchMemory(store, accountId);
    await store.putIdempotentResponse(accountId, KEY, { version: 1, outcomes: [...previous.slice(-49), row] });
    return row.id;
  });
}
