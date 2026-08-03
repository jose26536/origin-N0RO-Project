import type { AuditAction, AuditEntry } from "../types";

/** Immutable audit log append — never mutates prior entries. */
export function appendAudit(
  log: AuditEntry[],
  entry: Omit<AuditEntry, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  },
): AuditEntry[] {
  const next: AuditEntry = {
    id: entry.id ?? crypto.randomUUID(),
    action: entry.action,
    actor: entry.actor,
    targetType: entry.targetType,
    targetId: entry.targetId,
    note: entry.note,
    createdAt: entry.createdAt ?? new Date().toISOString(),
  };
  return [...log, next].slice(-500);
}

export function auditActionLabel(action: AuditAction): string {
  return action;
}
