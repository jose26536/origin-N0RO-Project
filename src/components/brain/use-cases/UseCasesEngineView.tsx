"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  approveUseCasesPackage,
  commentUseCasesPackage,
  generateUseCasesPackage,
  getUseCasesOverview,
} from "@/lib/actions/use-cases";
import type { UseCasesOverview, UseCasesPackagePayload } from "@/lib/use-cases";

const OverviewPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.OverviewPanel })),
);
const UseCasesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.UseCasesPanel })),
);
const FlowsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.FlowsPanel })),
);
const JourneyPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.JourneyPanel })),
);
const PermissionsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.PermissionsPanel })),
);
const SequencesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.SequencesPanel })),
);
const CoveragePanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CoveragePanel })),
);
const ValidationPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ValidationPanel })),
);
const HistoryPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.HistoryPanel })),
);
const ExportPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ExportPanel })),
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "use_cases", label: "Use Cases" },
  { id: "flows", label: "Flows" },
  { id: "journey", label: "Journey" },
  { id: "permissions", label: "Permissions" },
  { id: "sequences", label: "Sequence Diagrams" },
  { id: "coverage", label: "Coverage" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const UseCasesEngineView = memo(function UseCasesEngineView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<UseCasesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getUseCasesOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getUseCasesOverview(projectId)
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
      await generateUseCasesPackage(projectId, {
        forceNew: Boolean(data?.current && data.current.status !== "draft"),
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }, [data, projectId, refresh]);

  const approve = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await approveUseCasesPackage(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const postComment = useCallback(async () => {
    if (!data?.current || !comment.trim()) return;
    setBusy(true);
    try {
      await commentUseCasesPackage(data.current.id, comment.trim());
      setComment("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment failed.");
    } finally {
      setBusy(false);
    }
  }, [comment, data, refresh]);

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
        {error ?? "Use Cases Engine unavailable."}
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
              Use Cases Engine
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Executable business flows from an approved Requirements Package.
              No technologies. No implementation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || data.requirementsStatus !== "approved"}
              onClick={() => void generate()}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              {data.current ? "Regenerate" : "Generate package"}
            </button>
            <button
              type="button"
              disabled={
                busy ||
                !data.current ||
                data.current.status === "approved" ||
                data.current.coverage.uncoveredRequirementIds.length > 0
              }
              onClick={() => void approve()}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Approve
            </button>
          </div>
        </div>

        {data.requirementsStatus !== "approved" ? (
          <div className="mb-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
            Approve a Requirements Package before generating Use Cases.
          </div>
        ) : null}

        {error ? (
          <div className="mb-6 rounded-2xl bg-red-500/10 px-4 py-3 text-[13px] text-red-200 ring-1 ring-red-500/20">
            {error}
          </div>
        ) : null}

        <StatusStrip
          current={data.current}
          requirementsVersion={data.requirementsPackageVersion}
        />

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
              {tab === "use_cases" ? (
                <UseCasesPanel current={data.current} />
              ) : null}
              {tab === "flows" ? <FlowsPanel current={data.current} /> : null}
              {tab === "journey" ? (
                <JourneyPanel current={data.current} />
              ) : null}
              {tab === "permissions" ? (
                <PermissionsPanel current={data.current} />
              ) : null}
              {tab === "sequences" ? (
                <SequencesPanel current={data.current} />
              ) : null}
              {tab === "coverage" ? (
                <CoveragePanel current={data.current} />
              ) : null}
              {tab === "validation" ? (
                <ValidationPanel current={data.current} />
              ) : null}
              {tab === "history" ? (
                <HistoryPanel
                  data={data}
                  comment={comment}
                  onCommentChange={setComment}
                  onPostComment={() => void postComment()}
                  busy={busy}
                />
              ) : null}
              {tab === "export" ? <ExportPanel current={data.current} /> : null}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </div>
    </div>
  );
});

function StatusStrip({
  current,
  requirementsVersion,
}: {
  current: UseCasesPackagePayload | null;
  requirementsVersion: number | null;
}) {
  if (!current) {
    return (
      <div className="mb-6 rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] text-stone-500 ring-1 ring-white/[0.05]">
        No Use Cases Package yet
        {requirementsVersion != null
          ? ` — Requirements v${requirementsVersion} is ready.`
          : "."}
      </div>
    );
  }

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Chip label="Version" value={`v${current.version}`} />
      <Chip label="Status" value={current.status} />
      <Chip label="Use cases" value={String(current.useCases.length)} />
      <Chip label="Coverage" value={`${current.coverage.coveragePercent}%`} />
      <Chip
        label="Requirements"
        value={`v${current.requirementsPackageVersion}`}
      />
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
