"use client";

import { BlueprintView } from "@/components/brain/BlueprintView";
import { StatusPill } from "@/components/product/primitives";

/**
 * Post-payment customer dashboard.
 * Execution modules remain available here; sales/preview chrome is gone.
 */
export function CustomerBuildDashboard({ projectId }: { projectId: string }) {
  return (
    <div className="min-h-dvh bg-[#05060a]">
      <div className="border-b border-white/[0.08] bg-[#090b11]/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2">
          <StatusPill label="Build unlocked" tone="ok" />
          <StatusPill label="Execution contract = approved preview" tone="live" />
          <p className="text-[12px] text-[#9b98a8]">
            Live sprints, workers, QA, and delivery — no more sales interface.
          </p>
        </div>
      </div>
      <BlueprintView projectId={projectId} />
    </div>
  );
}
