"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  analyzeIntelligence,
  getIntelligence,
} from "@/lib/actions/intelligence";
import type { IntelligencePayload } from "@/lib/intelligence";
import { IntelWorkspaceHeader } from "./WorkspaceHeader";
import {
  addComment,
  approvedSectionIds,
  bumpSectionVersion,
  loadIntelState,
  saveIntelState,
  setSectionStatus,
} from "./state";
import {
  INTEL_WORKSPACES,
  type IntelWorkspaceId,
  type ProjectIntelState,
} from "./types";

const OverviewWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.OverviewWorkspace })),
);
const ValidationWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ValidationWorkspace })),
);
const CtoWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.CtoWorkspace })),
);
const RisksWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.RisksWorkspace })),
);
const ReadinessWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ReadinessWorkspace })),
);
const DependenciesWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.DependenciesWorkspace })),
);
const ArchitectureWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.ArchitectureWorkspace })),
);
const CostWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.CostWorkspace })),
);
const HealthWorkspace = lazy(() =>
  import("./workspaces").then((m) => ({ default: m.HealthWorkspace })),
);

export const BlueprintIntelligence = memo(function BlueprintIntelligence({
  projectId,
}: {
  projectId: string;
}) {
  const [active, setActive] = useState<IntelWorkspaceId>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [report, setReport] = useState<IntelligencePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<ProjectIntelState>(() =>
    loadIntelState(projectId),
  );
  const meta = INTEL_WORKSPACES.find((item) => item.id === active)!;

  useEffect(() => {
    let cancelled = false;
    void getIntelligence(projectId)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setError("Intelligence report is not available yet.");
          setLoading(false);
          return;
        }
        setReport(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load intelligence.",
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const commit = useCallback(
    (next: ProjectIntelState) => {
      saveIntelState(projectId, next);
      setState(next);
    },
    [projectId],
  );

  const exportWorkspace = useCallback(() => {
    window.print();
  }, []);

  const regenerate = useCallback(async () => {
    setRegenerating(true);
    try {
      const nextState = bumpSectionVersion(
        state,
        active,
        "Regenerated intelligence analysis",
      );
      commit(nextState);
      const data = await analyzeIntelligence(
        projectId,
        approvedSectionIds(nextState),
      );
      if (data) setReport(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to regenerate intelligence.",
      );
    } finally {
      setRegenerating(false);
    }
  }, [active, commit, projectId, state]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-stone-400">
        {error ?? "Intelligence report is not available yet."}
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.025]" />

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1400px]">
        <aside className="hidden w-64 shrink-0 border-r border-white/[0.05] px-4 py-6 lg:block">
          <p className="px-3 font-display text-[17px] tracking-[-0.02em]">
            N0RO
          </p>
          <p className="mt-1 px-3 text-[12px] text-stone-500">
            Blueprint Intelligence
          </p>
          <p className="mt-4 px-3 text-[13px] text-stone-400">
            {report.startupName}
          </p>
          <nav className="mt-8 space-y-1">
            {INTEL_WORKSPACES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(item.id)}
                className={`w-full rounded-xl px-3 py-2.5 text-left text-[13px] transition ${
                  active === item.id
                    ? "bg-white/[0.08] text-stone-50"
                    : "text-stone-400 hover:bg-white/[0.03] hover:text-stone-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 pb-28 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
            <div>
              <p className="font-display text-[16px]">Blueprint Intelligence</p>
              <p className="text-[12px] text-stone-500">{report.startupName}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="rounded-full px-3 py-1.5 text-[12px] text-stone-300 ring-1 ring-white/10"
            >
              {mobileNavOpen ? "Close" : "Sections"}
            </button>
          </div>

          {mobileNavOpen ? (
            <div className="mb-6 grid grid-cols-2 gap-2 lg:hidden">
              {INTEL_WORKSPACES.map((item) => (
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
            <IntelWorkspaceHeader
              workspaceId={active}
              title={meta.label}
              description={meta.description}
              state={state}
              regenerating={regenerating}
              onApprove={() =>
                commit(setSectionStatus(state, active, "approved"))
              }
              onReopen={() =>
                commit(setSectionStatus(state, active, "in_review"))
              }
              onRegenerate={() => void regenerate()}
              onExport={exportWorkspace}
              onAddComment={(body) => commit(addComment(state, active, body))}
            />
          ) : (
            <div className="mb-8">
              <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
                Blueprint Intelligence
              </p>
              <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
                {report.startupName}
              </h1>
              <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
                AI CTO review — validation, risk, readiness, and cost
                intelligence over your Blueprint.
              </p>
              <button
                type="button"
                disabled={regenerating}
                onClick={() => void regenerate()}
                className="mt-5 rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
              >
                {regenerating ? "Regenerating…" : "Regenerate analysis"}
              </button>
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
                <WorkspaceBody active={active} report={report} />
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
  report,
}: {
  active: IntelWorkspaceId;
  report: IntelligencePayload;
}) {
  switch (active) {
    case "overview":
      return <OverviewWorkspace report={report} />;
    case "validation":
      return <ValidationWorkspace report={report} />;
    case "cto":
      return <CtoWorkspace report={report} />;
    case "risks":
      return <RisksWorkspace report={report} />;
    case "readiness":
      return <ReadinessWorkspace report={report} />;
    case "dependencies":
      return <DependenciesWorkspace report={report} />;
    case "architecture":
      return <ArchitectureWorkspace report={report} />;
    case "cost":
      return <CostWorkspace report={report} />;
    case "health":
      return <HealthWorkspace report={report} />;
    default:
      return null;
  }
}
