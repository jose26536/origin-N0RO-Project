import type { AuditEntry, GeneratorId } from "../types";

export function appendAudit(
  audit: AuditEntry[],
  entry: Omit<AuditEntry, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  },
): AuditEntry[] {
  return [
    ...audit,
    {
      id: entry.id ?? crypto.randomUUID(),
      action: entry.action,
      generatorId: entry.generatorId,
      durationMs: entry.durationMs,
      inputVersion: entry.inputVersion,
      outputVersion: entry.outputVersion,
      errors: entry.errors,
      warnings: entry.warnings,
      actor: entry.actor,
      createdAt: entry.createdAt ?? new Date().toISOString(),
    },
  ].slice(-200);
}

export function startedAudit(input: {
  generatorId: GeneratorId | null;
  inputVersion: string;
  actor?: string;
}): Omit<AuditEntry, "id" | "createdAt"> {
  return {
    action: "started",
    generatorId: input.generatorId,
    durationMs: null,
    inputVersion: input.inputVersion,
    outputVersion: "",
    errors: [],
    warnings: [],
    actor: input.actor ?? "product-generator",
  };
}

export function finishedAudit(input: {
  generatorId: GeneratorId | null;
  inputVersion: string;
  outputVersion: string;
  durationMs: number;
  errors?: string[];
  warnings?: string[];
  actor?: string;
}): Omit<AuditEntry, "id" | "createdAt"> {
  return {
    action: "finished",
    generatorId: input.generatorId,
    durationMs: input.durationMs,
    inputVersion: input.inputVersion,
    outputVersion: input.outputVersion,
    errors: input.errors ?? [],
    warnings: input.warnings ?? [],
    actor: input.actor ?? "product-generator",
  };
}
