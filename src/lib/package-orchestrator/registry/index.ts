import type {
  PackageDefinition,
  PackageHandler,
  OrchestratorPackageId,
} from "../types";

type RegistryEntry = {
  definition: PackageDefinition;
  handler: PackageHandler;
};

const registry = new Map<OrchestratorPackageId, RegistryEntry>();

/** Self-register a package without modifying orchestrator executor code. */
export function registerPackage(
  definition: PackageDefinition,
  handler: PackageHandler,
): void {
  if (registry.has(definition.id)) {
    throw new Error(`Package already registered: ${definition.id}`);
  }
  registry.set(definition.id, { definition, handler });
}

export function getPackage(id: OrchestratorPackageId): RegistryEntry | null {
  return registry.get(id) ?? null;
}

export function listPackages(): PackageDefinition[] {
  return [...registry.values()]
    .map((e) => e.definition)
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

export function getHandler(id: OrchestratorPackageId): PackageHandler | null {
  return registry.get(id)?.handler ?? null;
}

export function clearRegistryForTests(): void {
  registry.clear();
}
