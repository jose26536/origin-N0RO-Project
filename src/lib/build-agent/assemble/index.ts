import { executeBuild } from "../execution-engine";
import type { BuildAgentInputs, BuildAgentSnapshot } from "../types";

export function assembleBuildAgent(input: BuildAgentInputs): BuildAgentSnapshot {
  return executeBuild(input);
}
