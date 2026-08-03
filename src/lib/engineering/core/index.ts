/** Engineering Brain Core — operating system for future architects. */

export type {
  ArchitectDefinition,
  ArchitectId,
  EngineeringDecision,
  EngineeringSessionPayload,
  EngineeringOverview,
  PackageStatus,
} from "../types";

export { buildEngineeringSession } from "../session";
export { buildDefaultRegistry } from "../registry";
export { ALLOWED_TRANSITIONS, canTransition } from "../workflow";
export { detectConflicts } from "../conflicts";
export { buildDependencyGraph } from "../graph";
