import type { ProjectTreeNode } from "../types";

/** Architecture-only folder tree — no code files. */
export function buildProjectTree(): ProjectTreeNode[] {
  const folders = [
    "project/",
    "project/backend/",
    "project/frontend/",
    "project/database/",
    "project/docs/",
    "project/tests/",
    "project/deployment/",
    "project/shared/",
  ];
  return folders.map((path) => ({
    path,
    kind: "folder" as const,
    purpose: `Architecture placeholder for ${path}`,
  }));
}
