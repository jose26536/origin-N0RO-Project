"use client";

import { lazy, memo, Suspense, useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BlueprintPayload } from "@/lib/brain/types";
import { WorkspaceHeader } from "./WorkspaceHeader";
import {
  addComment,
  bumpSectionVersion,
  loadStudioState,
  saveStudioState,
  setSectionStatus,
} from "./state";
import {
  STUDIO_WORKSPACES,
  type ProjectStudioState,
  type StudioWorkspaceId,
} from "./types";

const OverviewWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.OverviewWorkspace })),
);
const BusinessWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.BusinessWorkspace })),
);
const ProductWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ProductWorkspace })),
);
const UxWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.UxWorkspace })),
);
const ArchitectureWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ArchitectureWorkspace })),
);
const DatabaseWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.DatabaseWorkspace })),
);
const ApiWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ApiWorkspace })),
);
const RoadmapWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.RoadmapWorkspace })),
);
const PricingWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.PricingWorkspace })),
);

export const BlueprintStudio = memo(function BlueprintStudio({
  blueprint,
}: {
  blueprint: BlueprintPayload;
}) {
  const [active, setActive] = useState<StudioWorkspaceId>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [state, setState] = useState<ProjectStudioState>(() =>
    loadStudioState(blueprint.projectId),
  );
  const meta = STUDIO_WORKSPACES.find((item) => item.id === active)!;

  const commit = useCallback(
    (next: ProjectStudioState) => {
      saveStudioState(blueprint.projectId, next);
      setState(next);
    },
    [blueprint.projectId],
  );

  const exportWorkspace = useCallback(() => {
    window.print();
  }, []);

  return (
    <div className="relative min-h-dvh bg-transparent text-white">
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1400px]">
        <aside className="hidden w-56 shrink-0 border-r border-white/[0.08] px-3 py-6 lg:block">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">
            Blueprint Studio
          </p>
          <p className="mt-2 px-3 text-[13px] text-[#9b98a8]">
            {blueprint.startupName}
          </p>
          <nav className="mt-6 space-y-0.5">
            {STUDIO_WORKSPACES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(item.id)}
                className={`w-full rounded-xl px-3 py-2.5 text-left text-[13px] transition ${
                  active === item.id
                    ? "bg-gradient-to-r from-[rgba(168,85,247,0.25)] to-[rgba(110,168,255,0.12)] font-medium text-white shadow-[inset_0_0_0_1px_rgba(168,85,247,0.35)]"
                    : "text-[#9b98a8] hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-8 space-y-2 px-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
              Export
            </p>
            {(
              [
                "Investor PDF",
                "Blueprint PDF",
                "Technical PDF",
                "Roadmap PDF",
                "Proposal PDF",
              ] as const
            ).map((label) => (
              <button
                key={label}
                type="button"
                onClick={exportWorkspace}
                className="block w-full rounded-lg px-2 py-1.5 text-left text-[12px] text-[#9b98a8] hover:bg-white/[0.04] hover:text-white"
              >
                {label}
              </button>
            ))}
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 pb-28 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
            <div>
              <p className="font-display text-[16px]">Blueprint Studio</p>
              <p className="text-[12px] text-stone-500">{blueprint.startupName}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="rounded-full px-3 py-1.5 text-[12px] text-stone-300 ring-1 ring-white/10"
            >
              {mobileNavOpen ? "Close" : "Workspaces"}
            </button>
          </div>

          {mobileNavOpen ? (
            <div className="mb-6 grid grid-cols-2 gap-2 lg:hidden">
              {STUDIO_WORKSPACES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActive(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`rounded-xl px-3 py-2 text-left text-[12px] ${
                    active === item.id
                      ? "bg-white/[0.08] text-stone-50"
                      : "bg-white/[0.03] text-stone-400"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {active !== "overview" ? (
            <WorkspaceHeader
              workspaceId={active}
              title={meta.label}
              description={meta.description}
              state={state}
              onApprove={() =>
                commit(setSectionStatus(state, active, "approved"))
              }
              onReopen={() =>
                commit(setSectionStatus(state, active, "in_review"))
              }
              onRegenerate={() =>
                commit(
                  bumpSectionVersion(
                    state,
                    active,
                    "Marked for regenerate — Brain output remains source of truth",
                  ),
                )
              }
              onExport={exportWorkspace}
              onAddComment={(body) => commit(addComment(state, active, body))}
            />
          ) : (
            <div className="mb-8">
              <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
                Blueprint Studio
              </p>
              <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
                {blueprint.startupName}
              </h1>
              <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
                A professional product workspace built from your Blueprint —
                not an AI report.
              </p>
            </div>
          )}

          <Suspense
            fallback={
              <div className="flex h-40 items-center justify-center">
                <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
              </div>
            }
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <WorkspaceBody active={active} blueprint={blueprint} />
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>
    </div>
  );
});

function WorkspaceBody({
  active,
  blueprint,
}: {
  active: StudioWorkspaceId;
  blueprint: BlueprintPayload;
}) {
  switch (active) {
    case "overview":
      return <OverviewWorkspace blueprint={blueprint} />;
    case "business":
      return <BusinessWorkspace blueprint={blueprint} />;
    case "product":
      return <ProductWorkspace blueprint={blueprint} />;
    case "ux":
      return <UxWorkspace blueprint={blueprint} />;
    case "architecture":
      return <ArchitectureWorkspace blueprint={blueprint} />;
    case "database":
      return <DatabaseWorkspace blueprint={blueprint} />;
    case "api":
      return <ApiWorkspace blueprint={blueprint} />;
    case "roadmap":
      return <RoadmapWorkspace blueprint={blueprint} />;
    case "pricing":
      return <PricingWorkspace blueprint={blueprint} />;
    default:
      return null;
  }
}
