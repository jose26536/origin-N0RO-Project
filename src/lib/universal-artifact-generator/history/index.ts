import type { ArtifactHistoryEntry } from "../types";

export function appendHistory(
  existing: ArtifactHistoryEntry[],
  incoming: ArtifactHistoryEntry[],
): ArtifactHistoryEntry[] {
  return [...existing.slice(-40), ...incoming].slice(-80);
}

export function historyEntry(
  action: string,
  note: string,
): ArtifactHistoryEntry {
  return {
    id: crypto.randomUUID(),
    action,
    note,
    createdAt: new Date().toISOString(),
  };
}
