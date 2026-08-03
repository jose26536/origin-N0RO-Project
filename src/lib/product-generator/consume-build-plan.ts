/**
 * Product Generator consume surface for approved Build Plans.
 * Planning lives only in Build Planner — this module does not invent order,
 * effort, or phases.
 */
export { getApprovedBuildPlanForProductGenerator } from "@/lib/actions/build-planner";
export type { BuildPlanPayload } from "@/lib/build-planner";
