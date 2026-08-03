import type {
  ImplementationFactoryPayload,
  ModuleGeneration,
  RegenerationPlan,
} from "../types";

/** Incremental regeneration — only changed modules. */
export function planRegeneration(input: {
  modules: ModuleGeneration[];
  previous: ImplementationFactoryPayload | null;
  changedModuleIds?: string[];
}): RegenerationPlan {
  if (!input.previous) {
    return {
      fullRebuild: true,
      regeneratedModuleIds: input.modules.map((m) => m.sourceModuleId),
      skippedModuleIds: [],
      reason: "Initial implementation — generate all modules",
    };
  }

  const prevTokens = new Map(
    input.previous.snapshot.modules.map((m) => [m.sourceModuleId, m.changeToken]),
  );
  const changed = new Set(input.changedModuleIds ?? []);

  const regenerated = input.modules.filter((m) => {
    const prev = prevTokens.get(m.sourceModuleId);
    if (prev == null) return true;
    if (prev !== m.changeToken) return true;
    if (changed.has(m.sourceModuleId)) return true;
    return false;
  });

  const regeneratedModuleIds = regenerated.map((m) => m.sourceModuleId);
  const skippedModuleIds = input.modules
    .map((m) => m.sourceModuleId)
    .filter((id) => !regeneratedModuleIds.includes(id));

  if (regeneratedModuleIds.length === 0) {
    return {
      fullRebuild: false,
      regeneratedModuleIds: [],
      skippedModuleIds: input.modules.map((m) => m.sourceModuleId),
      reason: "No module change tokens differ — skip code regen",
    };
  }

  return {
    fullRebuild: regeneratedModuleIds.length === input.modules.length,
    regeneratedModuleIds,
    skippedModuleIds,
    reason: `Incremental: regenerate ${regeneratedModuleIds.length} module(s), skip ${skippedModuleIds.length}`,
  };
}
