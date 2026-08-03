export * from "./types";
export {
  buildExecutionGraph,
  buildDependencyMatrix,
  computeCriticalPath,
  buildParallelGroups,
  detectCircularPackages,
  PACKAGE_DEPENDENCIES,
} from "./graph";
export { buildBuildPlan } from "./plan";

import { assertTransition } from "@/lib/engineering/workflow";
import type { BuildPlannerStatus } from "./types";

export function assertBuildPlannerTransition(
  from: BuildPlannerStatus,
  to: BuildPlannerStatus,
) {
  assertTransition(from, to);
}
