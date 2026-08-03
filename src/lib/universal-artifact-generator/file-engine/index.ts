import type { FileConflictPolicy, UniversalArtifact } from "../types";
import { normalizePath, extensionFromPath } from "../metadata";

export function resolveFilePlacement(input: {
  path: string;
  name: string;
  preferredExtension?: string | null;
}): { path: string; name: string; extension: string | null } {
  const path = normalizePath(input.path);
  const baseName = input.name || path.split("/").pop() || "artifact";
  const existingExt = extensionFromPath(path);
  const extension = existingExt ?? input.preferredExtension ?? null;
  const finalPath =
    existingExt || !extension
      ? path
      : path.includes(".")
        ? path
        : `${path}.${extension}`;
  return { path: finalPath, name: baseName, extension };
}

export function applyConflictPolicy(input: {
  existing: UniversalArtifact | undefined;
  policy: FileConflictPolicy;
  incoming: UniversalArtifact;
}): {
  action: "created" | "overwritten" | "skipped" | "versioned" | "failed";
  artifact: UniversalArtifact | null;
  error: string | null;
} {
  if (!input.existing) {
    return { action: "created", artifact: input.incoming, error: null };
  }

  switch (input.policy) {
    case "overwrite":
      return {
        action: "overwritten",
        artifact: {
          ...input.incoming,
          id: input.existing.id,
          version: input.existing.version + 1,
          history: [
            ...input.existing.history.slice(-40),
            ...input.incoming.history,
          ],
        },
        error: null,
      };
    case "skip":
      return { action: "skipped", artifact: input.existing, error: null };
    case "version":
      return {
        action: "versioned",
        artifact: {
          ...input.incoming,
          id: `${input.existing.id}@v${input.existing.version + 1}`,
          version: input.existing.version + 1,
        },
        error: null,
      };
    case "fail":
      return {
        action: "failed",
        artifact: null,
        error: `Conflict at ${input.existing.metadata.path}`,
      };
    default:
      return {
        action: "failed",
        artifact: null,
        error: "Unknown conflict policy",
      };
  }
}

export function detectPathConflicts(
  artifacts: UniversalArtifact[],
): Array<{ path: string; ids: string[] }> {
  const byPath = new Map<string, string[]>();
  for (const a of artifacts) {
    if (a.type === "folder") continue;
    const path = a.metadata.path;
    const list = byPath.get(path) ?? [];
    list.push(a.id);
    byPath.set(path, list);
  }
  return [...byPath.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([path, ids]) => ({ path, ids }));
}

export function isValidArtifactPath(path: string): boolean {
  if (!path || path.includes("..") || path.startsWith("/")) return false;
  if (/[\0<>"|?*]/.test(path)) return false;
  return true;
}
