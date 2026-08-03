"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  approveRequirementsPackage,
  enrichRequirementsPackage,
  generateRequirementsPackage,
  getRequirementsOverview,
} from "@/lib/actions/requirements";
import type {
  RequirementsOverview,
  RequirementsPackagePayload,
} from "@/lib/requirements";

const OverviewPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.OverviewPanel })),
);
const FunctionalPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.FunctionalPanel })),
);
const NonFunctionalPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.NonFunctionalPanel })),
);
const ConstraintsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ConstraintsPanel })),
);
const TraceabilityPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.TraceabilityPanel })),
);
const HistoryPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.HistoryPanel })),
);
const CoveragePanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CoveragePanel })),
);
const ConflictsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ConflictsPanel })),
);
const DependencyGraphPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.DependencyGraphPanel })),
);
const GapAnalysisPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.GapAnalysisPanel })),
);
const CompletenessPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CompletenessPanel })),
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "functional", label: "Functional" },
  { id: "non_functional", label: "Non-Functional" },
  { id: "constraints", label: "Constraints" },
  { id: "coverage", label: "Coverage" },
  { id: "conflicts", label: "Conflicts" },
  { id: "dependencies", label: "Dependency Graph" },
  { id: "gaps", label: "Gap Analysis" },
  { id: "completeness", label: "Completeness" },
  { id: "traceability", label: "Traceability" },
  { id: "history", label: "History" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const RequirementsEngineView = memo(function RequirementsEngineView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<RequirementsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const refresh = useCallback(async () => {
    const overview = await getRequirementsOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getRequirementsOverview(projectId)
      .then((overview) => {
        if (cancelled) return;
        setData(overview);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await generateRequirementsPackage(projectId, {
        forceNew: Boolean(data?.current && data.current.status !== "draft"),
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }, [data, projectId, refresh]);

  const enrich = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await enrichRequirementsPackage(projectId);
      await refresh();
      setTab("completeness");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrichment failed.");
    } finally {
      setBusy(false);
    }
  }, [projectId, refresh]);

  const approve = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await approveRequirementsPackage(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const exportPackage = useCallback(() => {
    if (!data?.current) return;
    const blob = new Blob([JSON.stringify(data.current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `requirements-v${data.current.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [data]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-stone-400">
        {error ?? "Requirements Engine unavailable."}
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.025]" />

      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Requirements Engine
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Deterministic engineering specification from Blueprint +
              Intelligence. Requirements only — no technology decisions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void generate()}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
            >
              {data.current ? "Regenerate" : "Generate package"}
            </button>
            <button
              type="button"
              disabled={busy || !data.current}
              onClick={() => void enrich()}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
            >
              Re-enrich
            </button>
            <button
              type="button"
              disabled={
                busy ||
                !data.current ||
                data.current.status === "approved" ||
                data.current.traceability.defectCount > 0
              }
              onClick={() => void approve()}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={!data.current}
              onClick={exportPackage}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
            >
              Export
            </button>
          </div>
        </div>

        {error ? (
          <div className="mb-6 rounded-2xl bg-red-500/10 px-4 py-3 text-[13px] text-red-200 ring-1 ring-red-500/20">
            {error}
          </div>
        ) : null}

        <StatusStrip current={data.current} />

        <div className="mb-6 flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] transition ${
                tab === item.id
                  ? "bg-white/[0.08] text-stone-50"
                  : "text-stone-400 hover:text-stone-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <Suspense
          fallback={
            <div className="flex h-40 items-center justify-center">
              <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
            </div>
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {tab === "overview" ? <OverviewPanel data={data} /> : null}
              {tab === "functional" ? (
                <FunctionalPanel current={data.current} />
              ) : null}
              {tab === "non_functional" ? (
                <NonFunctionalPanel current={data.current} />
              ) : null}
              {tab === "constraints" ? (
                <ConstraintsPanel current={data.current} />
              ) : null}
              {tab === "coverage" ? (
                <CoveragePanel current={data.current} />
              ) : null}
              {tab === "conflicts" ? (
                <ConflictsPanel current={data.current} />
              ) : null}
              {tab === "dependencies" ? (
                <DependencyGraphPanel current={data.current} />
              ) : null}
              {tab === "gaps" ? (
                <GapAnalysisPanel current={data.current} />
              ) : null}
              {tab === "completeness" ? (
                <CompletenessPanel current={data.current} />
              ) : null}
              {tab === "traceability" ? (
                <TraceabilityPanel current={data.current} />
              ) : null}
              {tab === "history" ? <HistoryPanel data={data} /> : null}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </div>
    </div>
  );
});

function StatusStrip({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current) {
    return (
      <div className="mb-6 rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] text-stone-500 ring-1 ring-white/[0.05]">
        No Requirements Package yet. Generate one from Blueprint + Intelligence.
      </div>
    );
  }

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Chip label="Version" value={`v${current.version}`} />
      <Chip label="Status" value={current.status} />
          <Chip
            label="Completeness"
            value={
              current.intelligence
                ? String(current.intelligence.completeness.score)
                : "—"
            }
          />
          <Chip label="Blueprint" value={current.blueprintVersion} />
          <Chip label="Intelligence" value={current.intelligenceVersion} />
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#0c0c0c]/90 px-4 py-3 ring-1 ring-white/[0.06]">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 truncate text-[13px] text-stone-100">{value}</p>
    </div>
  );
}
