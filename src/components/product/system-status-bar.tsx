"use client";

import type { LiveOsOverview } from "@/lib/product/types";
import { StatusPill } from "./primitives";

function formatElapsed(ms: number | null): string {
  if (ms == null) return "—";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function SystemStatusBar({
  live,
  onOpenSearch,
}: {
  live: LiveOsOverview | null;
  onOpenSearch?: () => void;
}) {
  if (!live) {
    return (
      <div className="flex items-center gap-3 border-b border-white/[0.08] bg-[#090b11]/90 px-4 py-2 text-[11px] text-[#6b7280] backdrop-blur-xl">
        Syncing execution state…
      </div>
    );
  }

  const chips: Array<{ label: string; value: string; tone?: "live" | "ok" | "warn" | "bad" | "neutral" }> = [
    {
      label: "Health",
      value: live.systemHealth.label,
      tone: live.systemHealth.tone,
    },
    {
      label: "Workers",
      value: `${live.workersOnline} online`,
      tone: live.workersOnline > 0 ? "live" : "neutral",
    },
    {
      label: "Running",
      value: String(live.projectsRunning),
      tone: live.projectsRunning > 0 ? "live" : "neutral",
    },
    {
      label: "Queue",
      value: String(live.queueLength),
      tone: live.queueLength > 0 ? "warn" : "neutral",
    },
    {
      label: "Sprint",
      value: live.currentSprint ?? "—",
      tone: live.currentSprint ? "live" : "neutral",
    },
  ];

  return (
    <div
      className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-white/[0.08] bg-[#090b11]/92 px-4 py-2 backdrop-blur-xl"
      role="status"
      aria-live="polite"
    >
      {chips.map((c) => (
        <div
          key={c.label}
          className="flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.03] px-2.5 py-1"
        >
          <span className="text-[10px] uppercase tracking-[0.14em] text-[#6b7280]">
            {c.label}
          </span>
          <StatusPill label={c.value} tone={c.tone ?? "neutral"} />
        </div>
      ))}
      <div className="ml-auto flex items-center gap-2">
        <span className="hidden text-[10px] text-[#6b7280] sm:inline">
          Updated {new Date(live.fetchedAt).toLocaleTimeString()}
        </span>
        {onOpenSearch ? (
          <button
            type="button"
            onClick={onOpenSearch}
            className="rounded-full border border-white/[0.1] px-3 py-1 text-[11px] text-[#c4c2d0] transition hover:bg-white/[0.04]"
          >
            Search
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function formatWorkerElapsed(ms: number | null) {
  return formatElapsed(ms);
}
