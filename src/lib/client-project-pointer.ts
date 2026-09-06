/**
 * Client pointer vs Prisma precedence for the /start AppExperience.
 *
 * Prisma Project rows are authoritative.
 * Browser localStorage may hold only the project id key `n0ro_project_id`.
 * It is a resume hint, not a source of truth.
 */

export const CLIENT_PROJECT_STORAGE_KEY = "n0ro_project_id";

export type ClientPointerDecision =
  | { action: "welcome"; clearStorage: false }
  | { action: "clear-stale"; clearStorage: true }
  | {
      action: "hydrate";
      clearStorage: false;
      projectId: string;
      status: string;
    };

/**
 * Decide what /start does after reading localStorage and looking up Prisma.
 *
 * Conflict already implemented in AppExperience:
 * stale `n0ro_project_id` with no accessible Prisma row → clear storage,
 * stay on welcome. No error is shown.
 */
export function decideClientProjectPointer(
  storedId: string | null,
  project: { id: string; status: string } | null,
): ClientPointerDecision {
  if (!storedId) {
    return { action: "welcome", clearStorage: false };
  }
  if (!project) {
    return { action: "clear-stale", clearStorage: true };
  }
  return {
    action: "hydrate",
    clearStorage: false,
    projectId: project.id,
    status: project.status,
  };
}
