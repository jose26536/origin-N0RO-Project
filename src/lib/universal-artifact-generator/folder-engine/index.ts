import type { FolderMergeMode, FolderNode } from "../types";
import { normalizePath } from "../metadata";

export function applyFolderInstruction(input: {
  folders: FolderNode[];
  path: string;
  mode: FolderMergeMode;
}): {
  folders: FolderNode[];
  action: "created" | "merged" | "replaced" | "skipped";
} {
  const path = normalizePath(input.path);
  const name = path.split("/").pop() ?? path;
  const existing = input.folders.find((f) => f.path === path);

  if (!existing) {
    const withAncestors = ensureAncestors(input.folders, path);
    const folders: FolderNode[] = [
      ...withAncestors,
      { path, name, children: [], mode: input.mode },
    ];
    folders.sort((a, b) => a.path.localeCompare(b.path));
    return { folders, action: "created" };
  }

  if (input.mode === "skip") {
    return { folders: input.folders, action: "skipped" };
  }

  if (input.mode === "replace") {
    const withoutSubtree = input.folders.filter(
      (f) => f.path !== path && !f.path.startsWith(`${path}/`),
    );
    const folders: FolderNode[] = [
      ...withoutSubtree,
      { path, name, children: [], mode: "replace" },
    ];
    folders.sort((a, b) => a.path.localeCompare(b.path));
    return { folders, action: "replaced" };
  }

  if (input.mode === "append" || input.mode === "merge") {
    return {
      folders: input.folders.map((f) =>
        f.path === path ? { ...f, mode: input.mode } : f,
      ),
      action: "merged",
    };
  }

  return { folders: input.folders, action: "skipped" };
}

function ensureAncestors(folders: FolderNode[], path: string): FolderNode[] {
  const parts = path.split("/").filter(Boolean);
  const next: FolderNode[] = [...folders];
  let current = "";
  for (let i = 0; i < parts.length - 1; i++) {
    current = current ? `${current}/${parts[i]}` : parts[i]!;
    if (!next.some((f) => f.path === current)) {
      next.push({
        path: current,
        name: parts[i]!,
        children: [],
        mode: "merge",
      });
    }
  }
  return next;
}

export function linkChildFolders(folders: FolderNode[]): FolderNode[] {
  return folders.map((folder) => ({
    ...folder,
    children: folders
      .filter(
        (f) =>
          f.path.startsWith(`${folder.path}/`) &&
          f.path.split("/").length === folder.path.split("/").length + 1,
      )
      .map((f) => f.path)
      .sort(),
  }));
}

export function findDuplicateFolders(folders: FolderNode[]): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const f of folders) {
    if (seen.has(f.path)) dupes.push(f.path);
    seen.add(f.path);
  }
  return [...new Set(dupes)];
}
