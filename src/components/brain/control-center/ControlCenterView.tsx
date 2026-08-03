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
  exportControlCenterSession,
  getControlCenterOverview,
  refreshControlCenter,
} from "@/lib/control-center/actions";
import type {
  ControlCenterOverview,
  ControlCenterPayload,
} from "@/lib/control-center";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "workers", label: "AI Workers" },
  { id: "sprints", label: "Sprints" },
  { id: "timeline", label: "Timeline" },
  { id: "dependencies", label: "Dependencies" },
  { id: "progress", label: "Progress" },
  { id: "files", label: "Files" },
  { id: "tree", label: "Project Tree" },
  { id: "risks", label: "Risks" },
  { id: "recovery", label: "Recovery" },
  { id: "bus", label: "Bus" },
  { id: "reports", label: "Reports" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const STATUS: Record<string, string> = {
  completed: "text-emerald-400",
  finished: "text-emerald-400",
  approved: "text-emerald-400",
  running: "text-amber-300",
  working: "text-amber-300",
  waiting: "text-sky-400",
  blocked: "text-rose-400",
  failed: "text-rose-400",
  pending: "text-stone-500",
  idle: "text-stone-500",
  high: "text-rose-400",
  medium: "text-amber-300",
  low: "text-stone-400",
};

export const ControlCenterView = memo(function ControlCenterView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ControlCenterOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const refresh = useCallback(async () => {
    setData(await getControlCenterOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getControlCenterOverview(projectId)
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
    return <DashboardSkeleton />;
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <EmptyState
          title="Control Center unavailable"
          description={
            error ??
            "Refresh once Project Specification and agent packages are ready."
          }
        />
      </div>
    );
  }

  const session = data.current;
  const snap = session?.snapshot;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Execution OS"
        title="AI Development Control Center"
        description="Live project manager for AI workers — sprints, risks, recovery, and gates from real package state."
      />

      {error ? <p className="mt-4 text-[13px] text-rose-400">{error}</p> : null}

      {blocked ? (
        <div className="mt-4">
          <EmptyState
            title="Prerequisites missing"
            description={data.blockingIssues.join(" · ")}
          />
        </div>
      ) : null}

      {!session || !snap ? (
        <div className="mt-6">
          <EmptyState
            title="No live Control Center session"
            description="Generate or refresh the Control Center to assemble workers, sprints, timeline, and readiness from your current packages."
            actionLabel={blocked || busy ? undefined : "Refresh Control Center"}
            onAction={
              blocked || busy
                ? undefined
                : () => void run(() => refreshControlCenter(projectId))
            }
          />
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => run(() => refreshControlCenter(projectId))}
          className="mkt-grad-btn rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_0_20px_rgba(168,85,247,0.3)] disabled:opacity-50"
        >
          Refresh Control Center
        </button>
        <div className="flex flex-wrap gap-2 text-[11px]">
          {(
            [
              ["cursor", data.prerequisites.cursorPackage],
              ["claude", data.prerequisites.claudePackage],
              ["github", data.prerequisites.githubPackage],
              ["orch", data.prerequisites.orchestrator],
            ] as const
          ).map(([label, ok]) => (
            <span
              key={label}
              className={`rounded-full px-2.5 py-1 ring-1 ${
                ok
                  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
                  : "bg-stone-500/10 text-stone-500 ring-white/10"
              }`}
            >
              {label} {ok ? "●" : "○"}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Overall"
          value={snap ? `${snap.readiness.overall}%` : "—"}
        />
        <MetricTile
          label="Sprints left"
          value={String(snap?.mvp.remainingSprints ?? "—")}
        />
        <MetricTile
          label="Tasks left"
          value={String(snap?.mvp.remainingTasks ?? "—")}
        />
        <MetricTile
          label="High risks"
          value={String(
            snap?.risks.filter((r) => r.severity === "high").length ?? "—",
          )}
        />
        <MetricTile label="Status" value={session?.status ?? "none"} />
      </div>

      {snap ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <BarChart
            title="Sprint completion"
            bars={snap.sprintMonitor.slice(0, 8).map((s) => ({
              label: s.name ?? s.id,
              value: s.percent,
            }))}
            emptyLabel="No sprint monitor entries yet."
          />
          <HistoryChart
            title="Session versions"
            points={data.history.map((h) => h.version)}
            labels={data.history.map((h) => `v${h.version}`)}
            emptyLabel="Refresh Control Center to start version history."
          />
          <ActivityTimeline
            title="Live activity"
            items={snap.timeline.slice(0, 12).map((e) => ({
              id: e.id,
              title: e.action,
              detail: `${e.actor} — ${e.detail}`,
              at: e.at,
              tone: "live" as const,
            }))}
          />
          <ActivityTimeline
            title="Session history"
            items={(session?.history ?? []).slice(0, 10).map((h) => ({
              id: h.id,
              title: h.action,
              detail: h.note,
              at: h.createdAt,
              tone: "neutral" as const,
            }))}
            emptyLabel="No Control Center actions recorded yet."
          />
        </div>
      ) : null}

      {snap ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <GateChip
            label="Claude review?"
            ok={snap.gates.canClaudeReview}
            reason={snap.gates.reasons.claude}
          />
          <GateChip
            label="Cursor continue?"
            ok={snap.gates.canCursorContinue}
            reason={snap.gates.reasons.cursor}
          />
          <GateChip
            label="GitHub PR?"
            ok={snap.gates.canGitHubCreatePr}
            reason={snap.gates.reasons.github}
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
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="mt-6"
        >
          <TabBody tab={tab} session={session} busy={busy} run={run} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function GateChip({
  label,
  ok,
  reason,
}: {
  label: string;
  ok: boolean;
  reason: string;
}) {
  return (
    <div
      className={`rounded-xl px-3 py-2 ring-1 ${
        ok
          ? "bg-emerald-500/10 ring-emerald-500/20"
          : "bg-rose-500/10 ring-rose-500/20"
      }`}
    >
      <p className="text-[11px] text-stone-400">{label}</p>
      <p
        className={`text-[13px] font-medium ${ok ? "text-emerald-300" : "text-rose-300"}`}
      >
        {ok ? "Yes" : "No"}
      </p>
      <p className="mt-1 text-[11px] text-stone-500">{reason}</p>
    </div>
  );
}

function TabBody({
  tab,
  session,
  busy,
  run,
}: {
  tab: TabId;
  session: ControlCenterPayload | null;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No snapshot yet. Refresh after Project Specification (and ideally
          Cursor / Claude / GitHub packages) exist.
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
            What&apos;s left until MVP
          </p>
          <p className="mt-2 text-[14px] text-stone-100">{s.mvp.answer}</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
            {s.mvp.blockers.slice(0, 8).map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Active sprint
          </p>
          {(() => {
            const active =
              s.sprintMonitor.find((x) => x.status === "running") ??
              s.sprintMonitor.find((x) => x.status === "blocked") ??
              s.sprintMonitor[0];
            if (!active)
              return (
                <p className="mt-2 text-[13px] text-stone-400">No sprints</p>
              );
            return (
              <div className="mt-2">
                <p className="text-[15px] text-stone-100">
                  {active.id} · {active.name}
                </p>
                <p className={`mt-1 text-[13px] ${STATUS[active.status]}`}>
                  {active.status} · {active.percent}%
                </p>
                <ProgressBar value={active.percent} />
              </div>
            );
          })()}
        </StudioCard>
      </div>
    );
  }

  if (tab === "workers") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {s.workers.map((w) => (
          <StudioCard key={w.id}>
            <div className="flex items-center justify-between">
              <p className="text-[14px] text-stone-100">{w.name}</p>
              <span className={`text-[11px] ${STATUS[w.status]}`}>
                {w.status}
              </span>
            </div>
            <p className="mt-2 text-[12px] text-stone-400">
              {w.currentTask ?? "—"}
            </p>
            <p className="mt-2 text-[11px] text-stone-500">
              v{w.packageVersion ?? "—"}
              {w.outdated ? " · outdated" : ""}
            </p>
            <p className="mt-2 text-[11px] text-stone-500">{w.gateReason}</p>
          </StudioCard>
        ))}
      </div>
    );
  }

  if (tab === "sprints") {
    return (
      <StudioCard>
        <ul className="space-y-3">
          {s.sprintMonitor.map((sp) => (
            <li key={sp.id} className="border-b border-white/[0.04] pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] text-stone-100">
                  {sp.id} — {sp.name}
                </span>
                <span className={`text-[11px] ${STATUS[sp.status]}`}>
                  {sp.status} · {sp.percent}%
                </span>
              </div>
              <ProgressBar value={sp.percent} />
              <p className="mt-1 text-[11px] text-stone-500">
                Files {sp.files} · {sp.tests}
                {sp.blockedBy ? ` · blocked by ${sp.blockedBy}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "timeline") {
    return (
      <StudioCard>
        <ul className="space-y-3">
          {s.timeline.map((e) => (
            <li key={e.id} className="flex gap-3 text-[12px]">
              <span className="w-40 shrink-0 font-mono text-stone-500">
                {e.at.slice(11, 19) || e.at.slice(0, 19)}
              </span>
              <span className="w-24 shrink-0 text-stone-400">{e.actor}</span>
              <span className="text-stone-200">
                <span className="text-stone-100">{e.action}</span> — {e.detail}
              </span>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "dependencies") {
    return (
      <StudioCard>
        {s.dependencyBlocks.length === 0 ? (
          <p className="text-[13px] text-stone-400">No blocked sprints</p>
        ) : (
          <ul className="space-y-4">
            {s.dependencyBlocks.map((d) => (
              <li key={d.id}>
                <p className="text-[13px] text-stone-100">{d.sprintName}</p>
                <ul className="mt-2 space-y-1 border-l border-white/10 pl-4 text-[12px] text-stone-400">
                  {d.chain.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </StudioCard>
    );
  }

  if (tab === "progress") {
    return (
      <StudioCard>
        <p className="text-[14px] text-stone-100">
          Overall {s.readiness.overall}%
        </p>
        <div className="mt-4 space-y-3">
          {s.readiness.layers.map((l) => (
            <div key={l.id}>
              <div className="flex justify-between text-[12px]">
                <span className="text-stone-300">{l.label}</span>
                <span className="text-stone-400">{l.percent}%</span>
              </div>
              <ProgressBar value={l.percent} />
            </div>
          ))}
        </div>
      </StudioCard>
    );
  }

  if (tab === "files") {
    return (
      <StudioCard>
        <ul className="max-h-[28rem] space-y-2 overflow-y-auto text-[12px]">
          {s.fileActivity.map((f) => (
            <li key={f.id} className="flex gap-2">
              <span className={`w-28 shrink-0 ${STATUS[f.kind] ?? "text-stone-400"}`}>
                {f.kind}
              </span>
              <span className="font-mono text-stone-300">{f.path}</span>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "tree") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px]">
          {s.liveTree.map((n) => (
            <li
              key={n.id}
              className="flex items-center justify-between gap-3 border-b border-white/[0.04] py-2"
            >
              <span className="text-stone-200">
                {n.name}{" "}
                <span className="text-stone-500">[{n.layer}]</span>
              </span>
              <span className={STATUS[n.status]}>
                {n.status} · {n.percent}%
              </span>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "risks") {
    return (
      <StudioCard>
        <ul className="space-y-3">
          {s.risks.map((r) => (
            <li key={r.id}>
              <p className={`text-[12px] ${STATUS[r.severity]}`}>
                [{r.severity}] {r.area}
              </p>
              <p className="text-[13px] text-stone-100">{r.title}</p>
              <p className="text-[12px] text-stone-500">{r.detail}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "recovery") {
    return (
      <StudioCard>
        <dl className="grid gap-3 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="text-stone-500">Last sprint</dt>
            <dd className="text-stone-100">
              {s.recovery.lastSprintId ?? "—"} {s.recovery.lastSprintName}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Last file</dt>
            <dd className="font-mono text-[12px] text-stone-300">
              {s.recovery.lastFile ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Last commit hint</dt>
            <dd className="font-mono text-[12px] text-stone-300">
              {s.recovery.lastCommitHint ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Next action</dt>
            <dd className="text-stone-100">{s.recovery.nextAction}</dd>
          </div>
        </dl>
        <p className="mt-4 text-[12px] text-stone-500">
          Remaining tasks: {s.recovery.remainingTaskIds.length}
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
          {s.recovery.resumeInstructions.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "bus") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.communicationBus.map((m) => (
            <li key={m.id}>
              <span className="text-stone-100">
                {m.from} → {m.to}
              </span>{" "}
              <span className="text-stone-500">[{m.kind}]</span>
              <p className="text-stone-400">{m.payloadSummary}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  return (
    <StudioCard>
      <p className="text-[12px] text-stone-400">
        Artifacts generated via UAG under control-center/
      </p>
      <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto font-mono text-[11px] text-stone-500">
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
              run(() => exportControlCenterSession(session.id, format))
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

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
      <motion.div
        className="h-full rounded-full bg-stone-200/80"
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.35 }}
      />
    </div>
  );
}
