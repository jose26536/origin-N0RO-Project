"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportBuildAgentSession,
  getBuildAgentOverview,
  refreshBuildAgent,
} from "@/lib/build-agent/actions";
import type {
  BuildAgentOverview,
  BuildAgentPayload,
} from "@/lib/build-agent";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "workers", label: "Workers" },
  { id: "queue", label: "Module Queue" },
  { id: "deps", label: "Dependency Graph" },
  { id: "incremental", label: "Incremental Build" },
  { id: "compile", label: "Compile" },
  { id: "merge", label: "Merge" },
  { id: "rollback", label: "Rollback" },
  { id: "progress", label: "Progress" },
  { id: "timeline", label: "Timeline" },
  { id: "metrics", label: "Metrics" },
  { id: "checkpoints", label: "Checkpoints" },
  { id: "reports", label: "Reports" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const BuildAgentView = memo(function BuildAgentView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<BuildAgentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const refresh = useCallback(async () => {
    setData(await getBuildAgentOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getBuildAgentOverview(projectId)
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
        {error ?? "Build Agent unavailable"}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const s = session?.snapshot;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Autonomous Software Builder"
        title="Build Agent"
        description="Executes the approved Project Specification and Build Plan only — parallel workers, incremental rebuilds, merge, compile, checkpoints, rollback. No architecture decisions."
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
          onClick={() => run(() => refreshBuildAgent(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Run Build Agent
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Modules"
          value={s ? String(s.discovery.modules.length) : "—"}
        />
        <MetricTile
          label="Rebuild"
          value={s ? String(s.incremental.rebuildModuleIds.length) : "—"}
        />
        <MetricTile
          label="Progress"
          value={s ? `${s.progress.overallPercent}%` : "—"}
        />
        <MetricTile
          label="Conflicts"
          value={s ? String(s.merge.conflicts.length) : "—"}
        />
        <MetricTile
          label="GitHub"
          value={s?.gate.githubReady ? "Ready" : "Not ready"}
        />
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
          <TabBody tab={tab} session={session} busy={busy} run={run} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function TabBody({
  tab,
  session,
  busy,
  run,
}: {
  tab: TabId;
  session: BuildAgentPayload | null;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No Build Agent run yet. Requires approved Project Specification + Build
          Plan.
        </p>
      </StudioCard>
    );
  }
  const s = session.snapshot;

  if (tab === "overview") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Gate
          </p>
          <p className="mt-2 text-[14px] text-stone-100">{s.gate.reason}</p>
          <p className="mt-2 text-[12px] text-stone-400">
            Sources: {s.discovery.sourcePackages.join(", ") || "spec"}
          </p>
          <p className="mt-1 text-[11px] text-emerald-300/80">
            executeOnly · noArchitectureDecisions · noTechnologyDecisions
          </p>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Incremental
          </p>
          <p className="mt-2 text-[13px] text-stone-300">{s.incremental.reason}</p>
        </StudioCard>
      </div>
    );
  }

  if (tab === "workers") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.assignments.slice(0, 24).map((a) => (
          <StudioCard key={a.id}>
            <p className="text-[13px] text-stone-100">{a.workerName}</p>
            <p className="mt-1 text-[12px] text-amber-200/90">{a.moduleName}</p>
            <p className="mt-2 text-[11px] text-stone-500">
              [{a.status}] · group {a.parallelGroup} · v{a.version}
            </p>
          </StudioCard>
        ))}
      </div>
    );
  }

  if (tab === "queue" || tab === "progress") {
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-500">
          Overall {s.progress.overallPercent}%
        </p>
        <ul className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto font-mono text-[12px] text-stone-300">
          {s.progress.modules.map((m) => (
            <li key={m.moduleId}>
              <span className="inline-block w-40 truncate text-stone-400">
                {m.name}
              </span>{" "}
              <span className="text-amber-200/90">{m.bar}</span>{" "}
              <span className="text-stone-500">{m.status}</span>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "deps") {
    return (
      <StudioCard>
        <pre className="max-h-96 overflow-auto text-[11px] text-stone-400">
          {s.dependencyGraph.mermaid}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "incremental") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">{s.incremental.reason}</p>
        <p className="mt-3 text-[12px] text-stone-400">
          Rebuild {s.incremental.rebuildModuleIds.length} · Skipped{" "}
          {s.incremental.skippedModuleIds.length}
        </p>
      </StudioCard>
    );
  }

  if (tab === "compile") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.compile.map((c) => (
            <li key={c.id}>
              <p className="text-stone-100">
                tsc={c.typescript} build={c.build} tests={c.tests} pkg=
                {c.packageValidation}
              </p>
              <p className="text-stone-500">
                {c.durationMs}ms · coverage {c.coveragePercent}%
              </p>
              {c.errors.map((e) => (
                <p key={e} className="text-rose-300">
                  {e}
                </p>
              ))}
              {c.warnings.map((w) => (
                <p key={w} className="text-amber-200">
                  {w}
                </p>
              ))}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "merge") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">
          Merged {s.merge.mergedArtifactCount} · silent merge forbidden
        </p>
        <ul className="mt-3 space-y-2 text-[12px] text-stone-400">
          {s.merge.conflicts.map((c) => (
            <li key={c.id}>
              [{c.status}] {c.detail}
            </li>
          ))}
          {s.merge.conflicts.length === 0 ? (
            <li>No conflicts</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "rollback") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.rollbacks.map((r) => (
            <li key={r.id}>
              <p className="text-rose-300">{r.failedModuleId}</p>
              <p className="text-emerald-300/80">
                Restored {r.restoredCheckpointId}
              </p>
              <p className="text-stone-500">{r.detail}</p>
            </li>
          ))}
          {s.rollbacks.length === 0 ? (
            <li className="text-stone-500">No rollbacks — compile green</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "timeline") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.timeline.map((t) => (
            <li key={t.id} className="flex gap-3">
              <span className="w-12 font-mono text-amber-200/90">
                {t.clockLabel}
              </span>
              <div>
                <p className="text-stone-100">
                  {t.actor} · {t.action}
                </p>
                <p className="text-stone-500">{t.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "metrics") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          <li>Compile time: {s.metrics.compileTimeMs}ms</li>
          <li>Build time: {s.metrics.buildTimeMs}ms</li>
          <li>Tests: {s.metrics.testsRun}</li>
          <li>Coverage: {s.metrics.coveragePercent}%</li>
          <li>Files: {s.metrics.filesTouched}</li>
          <li>
            Modules: {s.metrics.modulesCompleted}/{s.metrics.modulesTotal}
          </li>
          <li>Retries: {s.metrics.retries}</li>
          <li>Merge conflicts: {s.metrics.mergeConflicts}</li>
          <li>Rollbacks: {s.metrics.rollbackCount}</li>
          <li>Worker efficiency: {s.metrics.workerEfficiency}</li>
        </ul>
      </StudioCard>
    );
  }

  if (tab === "checkpoints") {
    return (
      <StudioCard>
        <ul className="max-h-[28rem] space-y-2 overflow-y-auto text-[12px]">
          {s.checkpoints.map((c) => (
            <li key={c.id}>
              <span className="text-stone-100">{c.moduleName}</span>{" "}
              <span className="text-stone-500">
                [{c.validation}] {c.workerId} · resumable
              </span>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "reports") {
    return (
      <StudioCard>
        <ul className="max-h-80 space-y-1 overflow-y-auto text-[11px] text-stone-500">
          {s.auditTrail.slice(0, 50).map((a) => (
            <li key={a.id}>
              {a.actor}: {a.action} — {a.detail}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  return (
    <StudioCard>
      <ul className="font-mono text-[11px] text-stone-500">
        {session.artifacts.map((a) => (
          <li key={a.id}>{a.metadata.path}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {(["markdown", "json", "zip"] as ExportFormat[]).map((format) => (
          <button
            key={format}
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => exportBuildAgentSession(session.id, format))
            }
            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10"
          >
            Export {format}
          </button>
        ))}
      </div>
    </StudioCard>
  );
}
