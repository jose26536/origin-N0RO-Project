import type {
  BuildAgentPayload,
  DependencyEdge,
  DiscoveredModule,
  IncrementalPlan,
} from "../types";
import { affectedModules } from "../dependency-engine";

/** Rebuild only modules affected by changes — never unrelated modules. */
export function planIncrementalBuild(input: {
  modules: DiscoveredModule[];
  edges: DependencyEdge[];
  previous: BuildAgentPayload | null;
  changedModuleIds?: string[];
}): IncrementalPlan {
  const prevTokens = new Map(
    (input.previous?.snapshot.discovery.modules ?? []).map((m) => [
      m.id,
      m.changeToken,
    ]),
  );

  const detectedChanged =
    input.changedModuleIds?.length
      ? input.changedModuleIds
      : input.modules
          .filter((m) => {
            const prev = prevTokens.get(m.id);
            return prev != null && prev !== m.changeToken;
          })
          .map((m) => m.id);

  // First run: all modules are in scope
  if (!input.previous) {
    return {
      changedModuleIds: input.modules.map((m) => m.id),
      rebuildModuleIds: input.modules.map((m) => m.id),
      skippedModuleIds: [],
      reason: "Initial build — all discovered modules from approved packages",
    };
  }

  if (detectedChanged.length === 0) {
    return {
      changedModuleIds: [],
      rebuildModuleIds: [],
      skippedModuleIds: input.modules.map((m) => m.id),
      reason: "No module change tokens differ — skip rebuild",
    };
  }

  const rebuildModuleIds = affectedModules({
    modules: input.modules,
    edges: input.edges,
    changedModuleIds: detectedChanged,
  });

  const rebuildSet = new Set(rebuildModuleIds);
  return {
    changedModuleIds: detectedChanged,
    rebuildModuleIds,
    skippedModuleIds: input.modules
      .map((m) => m.id)
      .filter((id) => !rebuildSet.has(id)),
    reason: `Incremental: ${detectedChanged.length} changed → ${rebuildModuleIds.length} rebuild (skipped ${input.modules.length - rebuildModuleIds.length})`,
  };
}
