"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  approveDomainModelPackage,
  commentDomainModelPackage,
  generateDomainModelPackage,
  getDomainModelOverview,
} from "@/lib/actions/domain-model";
import type {
  DomainModelOverview,
  DomainModelPackagePayload,
} from "@/lib/domain-model";

const OverviewPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.OverviewPanel })),
);
const EntitiesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.EntitiesPanel })),
);
const RelationshipsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.RelationshipsPanel })),
);
const BusinessRulesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.BusinessRulesPanel })),
);
const EventsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.EventsPanel })),
);
const CommandsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CommandsPanel })),
);
const QueriesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.QueriesPanel })),
);
const ContextsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ContextsPanel })),
);
const ErDiagramPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ErDiagramPanel })),
);
const ValidationPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ValidationPanel })),
);
const CoveragePanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CoveragePanel })),
);
const HistoryPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.HistoryPanel })),
);
const ExportPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ExportPanel })),
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "entities", label: "Entities" },
  { id: "relationships", label: "Relationships" },
  { id: "business_rules", label: "Business Rules" },
  { id: "events", label: "Events" },
  { id: "commands", label: "Commands" },
  { id: "queries", label: "Queries" },
  { id: "contexts", label: "Contexts" },
  { id: "er_diagram", label: "ER Diagram" },
  { id: "validation", label: "Validation" },
  { id: "coverage", label: "Coverage" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const DomainModelEngineView = memo(function DomainModelEngineView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<DomainModelOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getDomainModelOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getDomainModelOverview(projectId)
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
      await generateDomainModelPackage(projectId, {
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
      await approveDomainModelPackage(data.current.id);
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
      await commentDomainModelPackage(data.current.id, comment.trim());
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
        {error ?? "Domain Model Engine unavailable."}
      </div>
    );
  }

  const upstreamReady =
    data.requirementsStatus === "approved" &&
    data.useCasesStatus === "approved";

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.025]" />

      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Domain Model Engine
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Business domain structure from approved Requirements and Use Cases.
              No technologies. No persistence schemas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !upstreamReady}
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
                data.current.validation.some((v) => v.severity === "error") ||
                data.current.coverage.requirementsWithoutEntities.length > 0
              }
              onClick={() => void approve()}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Approve
            </button>
          </div>
        </div>

        {!upstreamReady ? (
          <div className="mb-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
            Approve Requirements and Use Cases packages before generating the
            Domain Model.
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
          useCasesVersion={data.useCasesPackageVersion}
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
              {tab === "entities" ? (
                <EntitiesPanel current={data.current} />
              ) : null}
              {tab === "relationships" ? (
                <RelationshipsPanel current={data.current} />
              ) : null}
              {tab === "business_rules" ? (
                <BusinessRulesPanel current={data.current} />
              ) : null}
              {tab === "events" ? <EventsPanel current={data.current} /> : null}
              {tab === "commands" ? (
                <CommandsPanel current={data.current} />
              ) : null}
              {tab === "queries" ? (
                <QueriesPanel current={data.current} />
              ) : null}
              {tab === "contexts" ? (
                <ContextsPanel current={data.current} />
              ) : null}
              {tab === "er_diagram" ? (
                <ErDiagramPanel current={data.current} />
              ) : null}
              {tab === "validation" ? (
                <ValidationPanel current={data.current} />
              ) : null}
              {tab === "coverage" ? (
                <CoveragePanel current={data.current} />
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
  useCasesVersion,
}: {
  current: DomainModelPackagePayload | null;
  requirementsVersion: number | null;
  useCasesVersion: number | null;
}) {
  if (!current) {
    return (
      <div className="mb-6 rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] text-stone-500 ring-1 ring-white/[0.05]">
        No Domain Model Package yet
        {requirementsVersion != null && useCasesVersion != null
          ? ` — Requirements v${requirementsVersion} and Use Cases v${useCasesVersion} are ready.`
          : "."}
      </div>
    );
  }

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Chip label="Version" value={`v${current.version}`} />
      <Chip label="Status" value={current.status} />
      <Chip label="Entities" value={String(current.entities.length)} />
      <Chip label="Coverage" value={`${current.coverage.coveragePercent}%`} />
      <Chip label="Requirements" value={`v${current.requirementsPackageVersion}`} />
      <Chip label="Use Cases" value={`v${current.useCasesPackageVersion}`} />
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
