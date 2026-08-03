"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  DashboardSkeleton,
  EmptyState,
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import { BarChart, HistoryChart } from "@/components/product/charts";
import { ActivityTimeline } from "@/components/product/timeline";
import {
  commentAiFactory,
  exportAiFactorySession,
  getAiFactoryOverview,
  launchAiFactory,
} from "@/lib/ai-factory/actions";
import type { AiFactoryOverview, AiFactoryPayload } from "@/lib/ai-factory";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "runtime", label: "Runtime" },
  { id: "live", label: "Live Sprint" },
  { id: "workers", label: "Active Workers" },
  { id: "files", label: "Current Files" },
  { id: "validation", label: "Validation" },
  { id: "recovery", label: "Recovery" },
  { id: "analytics", label: "Analytics" },
  { id: "knowledge", label: "Knowledge" },
  { id: "reports", label: "Reports" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const AiFactoryView = memo(function AiFactoryView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<AiFactoryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    setData(await getAiFactoryOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getAiFactoryOverview(projectId)
      .then((o) => {
        if (!cancelled) {
          setData(o);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load.");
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
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <EmptyState
          title="AI Factory unavailable"
          description={
            error ??
            "Launch the factory once Cursor and orchestration packages are ready."
          }
        />
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const snap = session?.snapshot;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Autonomous Development"
        title="AI Factory"
        description="Launch the Cursor workspace as a continuous multi-agent runtime — live sprints, validation, recovery, coaching."
      />

      {error ? (
        <p className="mt-4 text-[13px] text-rose-400">{error}</p>
      ) : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <p className="text-[13px] text-amber-200">
            Launch blocked until workspace prerequisites are ready:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
            {data.blockingIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      {!session || !snap ? (
        <div className="mt-6">
          <EmptyState
            title="Factory not launched"
            description="Start the AI Factory to bind live sprint progress, workers, and validation to this project's Cursor package."
            actionLabel={blocked || busy ? undefined : "Launch AI Factory"}
            onAction={
              blocked || busy
                ? undefined
                : () => void run(() => launchAiFactory(projectId))
            }
          />
        </div>
      ) : null}

      {!blocked && data.softWarnings.length > 0 ? (
        <StudioCard className="mt-4">
          <p className="text-[12px] text-[#9b98a8]">
            Soft inputs missing (factory still launches):
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] text-[#6b7280]">
            {data.softWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => run(() => launchAiFactory(projectId))}
          className="mkt-grad-btn rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_0_20px_rgba(168,85,247,0.3)] disabled:opacity-50"
        >
          Launch AI Factory
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Sprint"
          value={snap?.workspaceState.currentSprintId ?? "—"}
        />
        <MetricTile
          label="Completion"
          value={
            snap
              ? `${snap.workspaceState.estimatedCompletionPercent}%`
              : "—"
          }
        />
        <MetricTile
          label="Workers"
          value={String(snap?.workers.filter((w) => w.status !== "idle").length ?? 0)}
        />
        <MetricTile
          label="Validation"
          value={
            snap
              ? String(
                  snap.liveValidation.filter((v) => v.result === "PASS").length,
                )
              : "—"
          }
        />
        <MetricTile label="Status" value={session?.status ?? "none"} />
      </div>

      {snap ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <BarChart
            title="Live sprint progress"
            bars={snap.liveSprints.slice(0, 8).map((s) => ({
              label: s.sprintName,
              value: s.progressPercent,
            }))}
          />
          <BarChart
            title="Worker utilization"
            bars={snap.workers.map((w) => ({
              label: w.name,
              value: w.utilizationPercent,
            }))}
          />
          <HistoryChart
            title="Factory versions"
            points={data.history.map((h) => h.version)}
            labels={data.history.map((h) => `v${h.version}`)}
            emptyLabel="Launch the factory to begin version history."
          />
          <ActivityTimeline
            title="Runtime timeline"
            items={snap.timeline.slice(0, 12).map((e) => ({
              id: e.id,
              title: e.kind.replace(/_/g, " "),
              detail: e.detail,
              at: e.at,
              tone:
                e.kind === "validation"
                  ? "ok"
                  : e.kind === "recovery"
                    ? "warn"
                    : "live",
            }))}
          />
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-1 rounded-full border border-white/[0.08] bg-[#0e1118]/80 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-3 py-1.5 text-[11px] transition ${
              tab === t.id
                ? "bg-gradient-to-r from-[#a855f7] to-[#6ea8ff] font-semibold text-white"
                : "text-[#9b98a8] hover:text-white"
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
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="mt-6"
        >
          <TabBody
            tab={tab}
            session={session}
            busy={busy}
            comment={comment}
            setComment={setComment}
            run={run}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function TabBody({
  tab,
  session,
  busy,
  comment,
  setComment,
  run,
}: {
  tab: TabId;
  session: AiFactoryPayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No AI Factory runtime yet. Launch after Cursor Package is ready.
        </p>
      </StudioCard>
    );
  }

  const s = session.snapshot;

  if (tab === "overview") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-300">{s.gate.reason}</p>
        <ul className="mt-3 space-y-1 text-[12px] text-stone-500">
          <li>executable: {String(s.gate.executable)}</li>
          <li>auto progression: {String(s.gate.autoProgression)}</li>
          <li>live validation: {String(s.gate.liveValidation)}</li>
          <li>recovery: {String(s.gate.recoveryReady)}</li>
        </ul>
        <div className="mt-4 flex gap-2">
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Add comment"
            className="flex-1 rounded-lg bg-white/[0.04] px-3 py-2 text-[12px] text-stone-200 ring-1 ring-white/10"
          />
          <button
            type="button"
            disabled={busy || !comment.trim()}
            onClick={() =>
              run(async () => {
                await commentAiFactory(session.id, comment);
                setComment("");
              })
            }
            className="rounded-full bg-stone-100 px-3 py-1.5 text-[11px] text-stone-950 disabled:opacity-50"
          >
            Comment
          </button>
        </div>
      </StudioCard>
    );
  }

  if (tab === "runtime") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>worker: {s.runtime.currentWorker}</li>
          <li>completed: {s.runtime.completedTasks.length}</li>
          <li>blocked: {s.runtime.blockedTasks.length}</li>
          <li>checkpoints: {s.runtime.checkpoints.length}</li>
        </ul>
        <p className="mt-4 text-[12px] font-medium text-stone-200">State</p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-500">
          <li>sprint: {s.workspaceState.currentSprintName}</li>
          <li>file: {s.workspaceState.currentFile}</li>
          <li>task: {s.workspaceState.currentTaskTitle}</li>
          <li>est: {s.workspaceState.estimatedCompletionPercent}%</li>
        </ul>
      </StudioCard>
    );
  }

  if (tab === "live") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px] text-stone-300">
          {s.liveSprints.map((sp) => (
            <li key={sp.sprintId}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-100">
                  {sp.sprintId}: {sp.sprintName}
                </span>
                <span className="text-stone-500">
                  {sp.status} · {sp.progressPercent}%
                  {sp.autoStarted ? " · auto" : ""}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-stone-200"
                  style={{ width: `${sp.progressPercent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "workers") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {s.workers.map((w) => (
            <li key={w.id}>
              <span className="text-stone-200">{w.name}</span> — {w.status} ·{" "}
              {w.utilizationPercent}% · {w.currentFile ?? "—"}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] font-medium text-stone-200">Pipeline</p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-500">
          {s.pipeline.slice(0, 8).map((p) => (
            <li key={p.id}>
              {p.workerId} → {p.status}: {p.detail}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "files") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {s.runtime.activeFiles.map((f) => (
            <li key={f} className="font-mono text-[11px]">
              {f}
            </li>
          ))}
          {s.runtime.activeFiles.length === 0 ? (
            <li className="text-stone-500">No active files</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <ul className="max-h-96 space-y-1 overflow-y-auto text-[11px] text-stone-400">
          {s.liveValidation.slice(0, 60).map((v) => (
            <li key={v.id}>
              [{v.result}] {v.kind} · {v.filePath}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "recovery") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>sprint: {s.recovery.lastSprintId}</li>
          <li>task: {s.recovery.lastTaskId}</li>
          <li>file: {s.recovery.lastFile}</li>
          <li>checkpoint: {s.recovery.lastCheckpointId}</li>
          <li>worker: {s.recovery.lastWorkerId}</li>
        </ul>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[11px] text-stone-500">
          {s.recovery.resumeInstructions.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "analytics") {
    const a = s.analytics;
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>AI velocity: {a.aiVelocityTasksPerSprint}</li>
          <li>sprint velocity: {a.sprintVelocityPercent}%</li>
          <li>avg fixes: {a.averageFixes}</li>
          <li>retries: {a.retries}</li>
          <li>quality: {a.qualityScore}</li>
          <li>AI utilization: {a.aiUtilizationPercent}%</li>
        </ul>
        <ul className="mt-3 space-y-1 text-[11px] text-stone-500">
          {a.workerEfficiency.map((w) => (
            <li key={w.workerId}>
              {w.workerId}: {w.efficiencyPercent}% ({w.tasksHandled})
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "knowledge") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px] text-stone-400">
          {s.coaching.map((c) => (
            <li key={c.id}>
              <span className="text-amber-200/90">
                [{c.severity}] {c.title}
              </span>
              <p className="mt-1 text-[11px] text-stone-500">{c.detail}</p>
              <p className="text-[11px] text-stone-300">→ {c.action}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "reports") {
    return (
      <StudioCard>
        <p className="text-[12px] font-medium text-stone-200">Diff</p>
        <p className="mt-1 text-[11px] text-stone-500">
          {s.diff.labelYesterday} → {s.diff.labelToday} · risk {s.diff.risk} ·
          coverage Δ {s.diff.coverageDeltaPercent}%
        </p>
        <p className="mt-4 text-[12px] font-medium text-stone-200">Timeline</p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-500">
          {s.timeline.map((t) => (
            <li key={t.id}>
              [{t.kind}] {t.detail}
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
              run(() => exportAiFactorySession(session.id, format))
            }
            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10 disabled:opacity-50"
          >
            Export {format}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-1 text-[12px] text-stone-400">
        {session.exports.map((e) => (
          <li key={`${e.format}-${e.filename}-${e.createdAt}`}>
            {e.format} — {e.filename}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}
