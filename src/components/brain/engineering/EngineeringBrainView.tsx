"use client";

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  approveEngineeringSession,
  commentEngineeringSession,
  commentSoftwareArchitecture,
  getEngineeringOverview,
  openEngineeringSession,
  runApiArchitect,
  runBackendArchitect,
  runDatabaseArchitect,
  runCtoReview,
  runPerformanceArchitect,
  runSecurityArchitect,
  runSoftwareArchitect,
  transitionApiArchitecture,
  transitionBackendArchitecture,
  transitionCtoReview,
  transitionDatabaseArchitecture,
  transitionEngineeringSession,
  transitionPerformanceArchitecture,
  transitionSecurityArchitecture,
  transitionSoftwareArchitecture,
} from "@/lib/actions/engineering";
import type {
  EngineeringOverview,
  EngineeringSessionPayload,
  PackageStatus,
} from "@/lib/engineering";

const OverviewPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.OverviewPanel })),
);
const CouncilPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.CouncilPanel })),
);
const ArchitectsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ArchitectsPanel })),
);
const SessionsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.SessionsPanel })),
);
const DecisionGraphPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.DecisionGraphPanel })),
);
const DependenciesPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.DependenciesPanel })),
);
const WorkflowPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.WorkflowPanel })),
);
const ConflictsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ConflictsPanel })),
);
const ReviewsPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ReviewsPanel })),
);
const HistoryPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.HistoryPanel })),
);
const AuditPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.AuditPanel })),
);
const ExportPanel = lazy(() =>
  import("./panels").then((m) => ({ default: m.ExportPanel })),
);
const SoftwareArchitectPanel = lazy(() =>
  import("./SoftwareArchitectPanel").then((m) => ({
    default: m.SoftwareArchitectPanel,
  })),
);
const BackendArchitectPanel = lazy(() =>
  import("./BackendArchitectPanel").then((m) => ({
    default: m.BackendArchitectPanel,
  })),
);
const DatabaseArchitectPanel = lazy(() =>
  import("./DatabaseArchitectPanel").then((m) => ({
    default: m.DatabaseArchitectPanel,
  })),
);
const ApiArchitectPanel = lazy(() =>
  import("./ApiArchitectPanel").then((m) => ({
    default: m.ApiArchitectPanel,
  })),
);
const SecurityArchitectPanel = lazy(() =>
  import("./SecurityArchitectPanel").then((m) => ({
    default: m.SecurityArchitectPanel,
  })),
);
const PerformanceArchitectPanel = lazy(() =>
  import("./PerformanceArchitectPanel").then((m) => ({
    default: m.PerformanceArchitectPanel,
  })),
);
const CtoReviewPanel = lazy(() =>
  import("./CtoReviewPanel").then((m) => ({
    default: m.CtoReviewPanel,
  })),
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "council", label: "Council" },
  { id: "software_architect", label: "Software Architect" },
  { id: "backend_architect", label: "Backend Architect" },
  { id: "database_architect", label: "Database Architect" },
  { id: "api_architect", label: "API Architect" },
  { id: "security_architect", label: "Security Architect" },
  { id: "performance_architect", label: "Performance Architect" },
  { id: "cto_review", label: "CTO Review" },
  { id: "architects", label: "Architects" },
  { id: "sessions", label: "Sessions" },
  { id: "decision_graph", label: "Decision Graph" },
  { id: "dependencies", label: "Dependencies" },
  { id: "workflow", label: "Workflow" },
  { id: "conflicts", label: "Conflicts" },
  { id: "reviews", label: "Reviews" },
  { id: "history", label: "History" },
  { id: "audit", label: "Audit" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const EngineeringBrainView = memo(function EngineeringBrainView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<EngineeringOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");
  const [saComment, setSaComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getEngineeringOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getEngineeringOverview(projectId)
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

  const openSession = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await openEngineeringSession(projectId, {
        forceNew: Boolean(data?.current && data.current.status !== "draft"),
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open session.");
    } finally {
      setBusy(false);
    }
  }, [data, projectId, refresh]);

  const transition = useCallback(
    async (to: PackageStatus) => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        if (to === "approved") {
          await approveEngineeringSession(data.current.id);
        } else {
          await transitionEngineeringSession(data.current.id, to);
        }
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const postComment = useCallback(async () => {
    if (!data?.current || !comment.trim()) return;
    setBusy(true);
    try {
      await commentEngineeringSession(data.current.id, comment.trim());
      setComment("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment failed.");
    } finally {
      setBusy(false);
    }
  }, [comment, data, refresh]);

  const runSa = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runSoftwareArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Software Architect failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionSa = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionSoftwareArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const postSaComment = useCallback(async () => {
    if (!data?.current || !saComment.trim()) return;
    setBusy(true);
    try {
      await commentSoftwareArchitecture(data.current.id, saComment.trim());
      setSaComment("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh, saComment]);

  const runBa = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runBackendArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backend Architect failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionBa = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionBackendArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const runDa = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runDatabaseArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Database Architect failed.",
      );
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionDa = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionDatabaseArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const runAa = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runApiArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "API Architect failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionAa = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionApiArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const runSec = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runSecurityArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Security Architect failed.",
      );
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionSec = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionSecurityArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const runPerf = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runPerformanceArchitect(data.current.id);
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Performance & Scalability Architect failed.",
      );
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionPerf = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionPerformanceArchitecture(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

  const runCto = useCallback(async () => {
    if (!data?.current) return;
    setBusy(true);
    setError(null);
    try {
      await runCtoReview(data.current.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CTO Review failed.");
    } finally {
      setBusy(false);
    }
  }, [data, refresh]);

  const transitionCto = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        await transitionCtoReview(data.current.id, to);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Transition failed.");
      } finally {
        setBusy(false);
      }
    },
    [data, refresh],
  );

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
        {error ?? "Engineering Brain unavailable."}
      </div>
    );
  }

  const dmReady = data.domainModelStatus === "approved";

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.025]" />

      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Engineering Brain
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Operating system for AI architects — sessions, registry, workflow,
              conflicts, and audit. No technology decisions in this layer.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !dmReady}
              onClick={() => void openSession()}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              {data.current ? "Rebuild session" : "Open session"}
            </button>
            <button
              type="button"
              disabled={
                busy || !data.current || data.current.status !== "draft"
              }
              onClick={() => void transition("review")}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Send to review
            </button>
            <button
              type="button"
              disabled={
                busy ||
                !data.current ||
                data.current.status !== "review" ||
                data.current.validation.some((v) => v.severity === "error") ||
                data.current.conflicts.some((c) => c.severity === "error")
              }
              onClick={() => void transition("approved")}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Approve session
            </button>
          </div>
        </div>

        {!dmReady ? (
          <div className="mb-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
            Approve a Domain Model Package before opening an Engineering Session.
          </div>
        ) : null}

        {error ? (
          <div className="mb-6 rounded-2xl bg-red-500/10 px-4 py-3 text-[13px] text-red-200 ring-1 ring-red-500/20">
            {error}
          </div>
        ) : null}

        <StatusStrip
          current={data.current}
          domainModelVersion={data.domainModelVersion}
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
              {tab === "council" ? <CouncilPanel current={data.current} /> : null}
              {tab === "software_architect" ? (
                <SoftwareArchitectPanel
                  current={data.current}
                  busy={busy}
                  comment={saComment}
                  onCommentChange={setSaComment}
                  onRun={() => void runSa()}
                  onTransition={(to) => void transitionSa(to)}
                  onComment={() => void postSaComment()}
                />
              ) : null}
              {tab === "backend_architect" ? (
                <BackendArchitectPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runBa()}
                  onTransition={(to) => void transitionBa(to)}
                />
              ) : null}
              {tab === "database_architect" ? (
                <DatabaseArchitectPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runDa()}
                  onTransition={(to) => void transitionDa(to)}
                />
              ) : null}
              {tab === "api_architect" ? (
                <ApiArchitectPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runAa()}
                  onTransition={(to) => void transitionAa(to)}
                />
              ) : null}
              {tab === "security_architect" ? (
                <SecurityArchitectPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runSec()}
                  onTransition={(to) => void transitionSec(to)}
                />
              ) : null}
              {tab === "performance_architect" ? (
                <PerformanceArchitectPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runPerf()}
                  onTransition={(to) => void transitionPerf(to)}
                />
              ) : null}
              {tab === "cto_review" ? (
                <CtoReviewPanel
                  current={data.current}
                  busy={busy}
                  onRun={() => void runCto()}
                  onTransition={(to) => void transitionCto(to)}
                />
              ) : null}
              {tab === "architects" ? (
                <ArchitectsPanel current={data.current} />
              ) : null}
              {tab === "sessions" ? <SessionsPanel data={data} /> : null}
              {tab === "decision_graph" ? (
                <DecisionGraphPanel current={data.current} />
              ) : null}
              {tab === "dependencies" ? (
                <DependenciesPanel current={data.current} />
              ) : null}
              {tab === "workflow" ? (
                <WorkflowPanel current={data.current} />
              ) : null}
              {tab === "conflicts" ? (
                <ConflictsPanel current={data.current} />
              ) : null}
              {tab === "reviews" ? (
                <ReviewsPanel
                  current={data.current}
                  comment={comment}
                  onCommentChange={setComment}
                  onPostComment={() => void postComment()}
                  busy={busy}
                />
              ) : null}
              {tab === "history" ? <HistoryPanel data={data} /> : null}
              {tab === "audit" ? <AuditPanel current={data.current} /> : null}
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
  domainModelVersion,
}: {
  current: EngineeringSessionPayload | null;
  domainModelVersion: number | null;
}) {
  if (!current) {
    return (
      <div className="mb-6 rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] text-stone-500 ring-1 ring-white/[0.05]">
        No Engineering Session yet
        {domainModelVersion != null
          ? ` — Domain Model v${domainModelVersion} is ready.`
          : "."}
      </div>
    );
  }

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Chip label="Version" value={`v${current.version}`} />
      <Chip label="Status" value={current.status} />
      <Chip label="Architects" value={String(current.registry.length)} />
      <Chip label="Decisions" value={String(current.decisions.length)} />
      <Chip label="Conflicts" value={String(current.conflicts.length)} />
      <Chip label="Domain Model" value={`v${current.domainModelVersion}`} />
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
