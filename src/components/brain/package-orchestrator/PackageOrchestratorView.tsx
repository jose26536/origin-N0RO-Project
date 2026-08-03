"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportOrchestratorSession,
  getOrchestratorOverview,
  runPackageOrchestrator,
} from "@/lib/package-orchestrator/actions";
import type {
  OrchestratorOverview,
  OrchestratorPayload,
} from "@/lib/package-orchestrator";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "pipeline", label: "Pipeline" },
  { id: "registry", label: "Registry" },
  { id: "graph", label: "Dependencies" },
  { id: "artifacts", label: "Artifact Bus" },
  { id: "recovery", label: "Recovery" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const STATUS_COLOR: Record<string, string> = {
  completed: "text-emerald-400",
  skipped: "text-sky-400",
  running: "text-amber-300",
  waiting: "text-stone-500",
  failed: "text-rose-400",
  pending: "text-stone-500",
};

export const PackageOrchestratorView = memo(function PackageOrchestratorView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<OrchestratorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("pipeline");

  const refresh = useCallback(async () => {
    setData(await getOrchestratorOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getOrchestratorOverview(projectId)
      .then((o) => {
        if (!cancelled) {
          setData(o);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-stone-400">
        {error ?? "Orchestrator unavailable"}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Engineering OS"
        title="Package Orchestrator"
        description="Execution brain coordinating every AI package from the Project Specification — DAG scheduling, artifact bus, change detection."
      />
      {error ? <p className="mt-4 text-[13px] text-rose-400">{error}</p> : null}
      {blocked ? (
        <StudioCard className="mt-4">
          <ul className="list-disc pl-5 text-[12px] text-amber-200">
            {data.blockingIssues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      <div className="mt-6">
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => run(() => runPackageOrchestrator(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Run Orchestrator
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Progress"
          value={session ? `${session.progressPercent}%` : "—"}
        />
        <MetricTile
          label="Packages"
          value={String(data.registry.length)}
        />
        <MetricTile
          label="To Run"
          value={String(session?.packagesToRun.length ?? 0)}
        />
        <MetricTile label="Status" value={session?.status ?? "none"} />
      </div>

      <div className="mt-8 flex flex-wrap gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-3 py-1.5 text-[11px] transition ${
              tab === t.id
                ? "bg-stone-100 text-stone-950"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="mt-6"
        >
          <TabBody tab={tab} session={session} registry={data.registry} busy={busy} run={run} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function TabBody({
  tab,
  session,
  registry,
  busy,
  run,
}: {
  tab: TabId;
  session: OrchestratorPayload | null;
  registry: OrchestratorOverview["registry"];
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session && tab !== "registry") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No orchestration run yet. Run after Project Specification is ready.
        </p>
      </StudioCard>
    );
  }

  if (tab === "registry") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {registry.map((p) => (
            <li key={p.id}>
              <span className="text-stone-100">{p.name}</span> ({p.id}) — depends:{" "}
              {p.dependsOn.join(", ") || "none"} · parallel={String(
                p.canRunInParallel,
              )}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (!session) return null;

  if (tab === "pipeline") {
    return (
      <StudioCard>
        <div className="space-y-4">
          <div className="text-[12px] text-stone-500">Specification ✓</div>
          {session.graph.waves.map((w) => (
            <div key={w.id} className="border-l border-white/10 pl-4">
              <p className="text-[11px] uppercase tracking-wide text-stone-500">
                {w.id}
              </p>
              <ul className="mt-2 space-y-2">
                {w.packageIds.map((id) => {
                  const cp = session.checkpoints.find((c) => c.packageId === id);
                  const status = cp?.status ?? "pending";
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between text-[13px]"
                    >
                      <span className="text-stone-200">{id}</span>
                      <span className={STATUS_COLOR[status] ?? "text-stone-400"}>
                        {status}
                        {cp?.durationMs != null ? ` · ${cp.durationMs}ms` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </StudioCard>
    );
  }

  if (tab === "graph") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {session.graph.edges.map((e, i) => (
            <li key={`${e.from}-${e.to}-${i}`}>
              {e.to} → {e.from}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "artifacts") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {session.artifactBus.map((a) => (
            <li key={a.id}>
              {a.packageId} v{a.version} · {a.kind} · verified=
              {String(a.verified)}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "recovery") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">
          Last success:{" "}
          {session.recoveryPoint.lastSuccessfulPackageId ?? "—"}
        </p>
        <p className="mt-2 text-[13px] text-stone-400">
          Resume from: {session.recoveryPoint.resumeFrom ?? "—"}
        </p>
        <p className="mt-2 text-[12px] text-stone-500">
          Changed: {session.changeSet.changed.join(", ") || "none"}
        </p>
      </StudioCard>
    );
  }

  if (tab === "history") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.history.map((h) => (
            <li key={h.id}>
              {h.action}: {h.note}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  return (
    <StudioCard>
      <div className="flex flex-wrap gap-2">
        {(["markdown", "json", "zip"] as ExportFormat[]).map((format) => (
          <button
            key={format}
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => exportOrchestratorSession(session.id, format))
            }
            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10 disabled:opacity-50"
          >
            Export {format}
          </button>
        ))}
      </div>
    </StudioCard>
  );
}
