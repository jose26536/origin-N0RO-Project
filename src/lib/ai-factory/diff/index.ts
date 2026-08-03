import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { AiFactoryPayload, WorkspaceDiff, WorkspaceState } from "../types";

/** Workspace diff — yesterday vs today. */
export function buildWorkspaceDiff(input: {
  cursorPackage: CursorPackagePayload;
  state: WorkspaceState;
  previous: AiFactoryPayload | null;
}): WorkspaceDiff {
  const todayFiles = new Set(input.state.activeFiles);
  const yesterdayFiles = new Set(
    input.previous?.snapshot.workspaceState.activeFiles ?? [],
  );

  const filesAdded = [...todayFiles].filter((f) => !yesterdayFiles.has(f));
  const filesChanged = [...todayFiles].filter((f) => yesterdayFiles.has(f));
  const testsAdded = [...todayFiles].filter(
    (f) => /test|spec/i.test(f) && !yesterdayFiles.has(f),
  );

  const coverageDeltaPercent = Math.min(
    12,
    filesAdded.length * 2 + testsAdded.length * 3,
  );

  const risk: WorkspaceDiff["risk"] =
    filesAdded.length > 8 ? "high" : filesAdded.length > 3 ? "medium" : "low";

  return {
    labelYesterday: input.previous
      ? `v${input.previous.version}`
      : "baseline (no prior runtime)",
    labelToday: "current launch",
    filesAdded,
    filesChanged,
    testsAdded,
    coverageDeltaPercent,
    risk,
    notes: [
      `Sprint focus: ${input.state.currentSprintName ?? "n/a"}`,
      `Cursor package sprints: ${input.cursorPackage.sprints.length}`,
      "Diff is workspace-scoped — no architecture redesign",
    ],
  };
}
