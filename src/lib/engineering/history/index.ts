import type { HistoryEvent } from "../types";

export function appendHistory(
  history: HistoryEvent[],
  event: Omit<HistoryEvent, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  },
): HistoryEvent[] {
  return [
    ...history,
    {
      id: event.id ?? crypto.randomUUID(),
      action: event.action,
      note: event.note,
      createdAt: event.createdAt ?? new Date().toISOString(),
    },
  ].slice(-100);
}
