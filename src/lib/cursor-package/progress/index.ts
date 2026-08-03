import type { CursorSprint, ProgressMarker } from "../types";

/** Deterministic progress markers from 0% → 100%. */
export function buildProgressMarkers(sprints: CursorSprint[]): ProgressMarker[] {
  if (sprints.length === 0) {
    return [
      {
        percent: 0,
        label: "Not started",
        completedSprintIds: [],
        currentSprintId: null,
        remainingSprintIds: [],
      },
      {
        percent: 100,
        label: "Complete",
        completedSprintIds: [],
        currentSprintId: null,
        remainingSprintIds: [],
      },
    ];
  }

  const markers: ProgressMarker[] = [
    {
      percent: 0,
      label: "Not started",
      completedSprintIds: [],
      currentSprintId: sprints[0]!.id,
      remainingSprintIds: sprints.map((s) => s.id),
    },
  ];

  for (let i = 0; i < sprints.length; i++) {
    const completed = sprints.slice(0, i + 1).map((s) => s.id);
    const remaining = sprints.slice(i + 1).map((s) => s.id);
    const percent = Math.round(((i + 1) / sprints.length) * 100);
    markers.push({
      percent,
      label:
        i + 1 === sprints.length
          ? "Complete"
          : `After ${sprints[i]!.id}`,
      completedSprintIds: completed,
      currentSprintId: remaining[0] ?? null,
      remainingSprintIds: remaining,
    });
  }

  // Ensure distinctive mid markers exist even for short plans
  const needed = [15, 35, 55, 75, 90];
  for (const p of needed) {
    if (!markers.some((m) => m.percent === p)) {
      const idx = Math.max(
        0,
        Math.min(
          sprints.length - 1,
          Math.round((p / 100) * sprints.length) - 1,
        ),
      );
      const completed = sprints.slice(0, idx + 1).map((s) => s.id);
      const remaining = sprints.slice(idx + 1).map((s) => s.id);
      markers.push({
        percent: p,
        label: `Checkpoint ${p}%`,
        completedSprintIds: completed,
        currentSprintId: remaining[0] ?? null,
        remainingSprintIds: remaining,
      });
    }
  }

  return markers.sort((a, b) => a.percent - b.percent);
}
