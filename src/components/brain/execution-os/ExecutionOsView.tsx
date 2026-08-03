"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportExecutionOsSession,
  getExecutionOsOverview,
  refreshExecutionOs,
  searchExecutionOsMessages,
} from "@/lib/execution-os/actions";
import type {
  AgentMessage,
  ExecutionOsOverview,
  ExecutionOsPayload,
} from "@/lib/execution-os";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "supervisor", label: "Supervisor" },
  { id: "workers", label: "Workers" },
  { id: "bus", label: "Live Bus" },
  { id: "messages", label: "Messages" },
  { id: "delegation", label: "Delegation" },
  { id: "negotiation", label: "Negotiation" },
  { id: "recovery", label: "Recovery" },
  { id: "graph", label: "Execution Graph" },
  { id: "timeline", label: "Timeline" },
  { id: "metrics", label: "Metrics" },
  { id: "insights", label: "Insights" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ExecutionOsView = memo(function ExecutionOsView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ExecutionOsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AgentMessage[]>([]);

  const refresh = useCallback(async () => {
    setData(await getExecutionOsOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getExecutionOsOverview(projectId)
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
        {error ?? "Execution OS unavailable"}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const s = session?.snapshot;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Autonomous Multi-Agent"
        title="AI Execution OS"
        description="Workers coordinate, negotiate, delegate, recover, and advance themselves. Supervisor observes — nobody clicks buttons."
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
          onClick={() => run(() => refreshExecutionOs(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Refresh Execution OS
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Supervisor"
          value={s?.supervisor.mode ?? "—"}
        />
        <MetricTile
          label="Collab score"
          value={s ? String(s.metrics.collaborationScore) : "—"}
        />
        <MetricTile label="Messages" value={s ? String(s.bus.length) : "—"} />
        <MetricTile
          label="Decisions"
          value={s ? String(s.supervisor.decisions.length) : "—"}
        />
        <MetricTile
          label="Sprint"
          value={s?.sprintStatus.closed ? "Closed" : s?.sprintStatus.currentSprintName ?? "—"}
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
          <TabBody
            tab={tab}
            session={session}
            projectId={projectId}
            busy={busy}
            run={run}
            query={query}
            setQuery={setQuery}
            hits={hits}
            setHits={setHits}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function TabBody({
  tab,
  session,
  projectId,
  busy,
  run,
  query,
  setQuery,
  hits,
  setHits,
}: {
  tab: TabId;
  session: ExecutionOsPayload | null;
  projectId: string;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  query: string;
  setQuery: (v: string) => void;
  hits: AgentMessage[];
  setHits: (h: AgentMessage[]) => void;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No Execution OS snapshot yet. Refresh after Project Specification exists.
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
            Supervisor
          </p>
          <p className="mt-2 text-[14px] text-stone-100">{s.supervisor.summary}</p>
          <p className="mt-2 text-[12px] text-emerald-300/80">
            Next: {s.supervisor.nextAction}
          </p>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Sprint Heatmap
          </p>
          <ul className="mt-3 space-y-2 font-mono text-[12px] text-stone-300">
            {s.heatmap.map((h) => (
              <li key={h.workerId}>
                <span className="inline-block w-28 text-stone-400">{h.name}</span>{" "}
                <span className="text-amber-200/90">{h.bar}</span>
              </li>
            ))}
          </ul>
        </StudioCard>
      </div>
    );
  }

  if (tab === "supervisor") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.supervisor.decisions.map((d) => (
            <li key={d.id}>
              <span className="text-amber-200">[{d.kind}]</span>{" "}
              <span className="text-stone-100">{d.summary}</span>
              <p className="text-stone-500">{d.rationale}</p>
            </li>
          ))}
        </ul>
        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Audit trail
          </p>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto text-[11px] text-stone-400">
            {s.auditTrail.map((a) => (
              <li key={a.id}>{a.decision}</li>
            ))}
          </ul>
        </div>
      </StudioCard>
    );
  }

  if (tab === "workers") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.workers.map((w) => (
          <StudioCard key={w.id}>
            <p className="text-[14px] text-stone-100">{w.name}</p>
            <p className="mt-1 text-[11px] uppercase tracking-wide text-amber-200/80">
              {w.state}
            </p>
            <p className="mt-2 text-[12px] text-stone-400">{w.role}</p>
            <p className="mt-1 text-[12px] text-stone-300">
              {w.currentTask ?? "—"}
            </p>
            <p className="mt-2 text-[11px] text-stone-500">{w.responsibility}</p>
          </StudioCard>
        ))}
      </div>
    );
  }

  if (tab === "bus" || tab === "messages") {
    return (
      <StudioCard>
        {tab === "messages" ? (
          <div className="mb-4 flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search messages…"
              className="flex-1 rounded-lg bg-white/[0.04] px-3 py-2 text-[12px] text-stone-200 ring-1 ring-white/10"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  setHits(await searchExecutionOsMessages(projectId, query));
                })
              }
              className="rounded-full bg-stone-100 px-4 py-2 text-[12px] text-stone-950 disabled:opacity-50"
            >
              Search
            </button>
          </div>
        ) : null}
        <ul className="max-h-[28rem] space-y-3 overflow-y-auto text-[12px]">
          {(hits.length && tab === "messages" ? hits : s.bus).map((m) => (
            <li key={m.id} className="border-b border-white/5 pb-2">
              <p className="text-stone-100">
                FROM <span className="text-amber-200">{m.from}</span> TO{" "}
                <span className="text-sky-200">{m.to}</span> TYPE{" "}
                <span className="text-emerald-200">{m.type}</span>
              </p>
              <p className="text-stone-400">{m.payload}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "delegation") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.delegations.map((d) => (
            <li key={d.id}>
              <p className="text-stone-100">
                {d.reason} → {d.toWorker}
              </p>
              <p className="text-stone-500">
                {d.specialty} · {d.status} · automatic={String(d.automatic)}
              </p>
            </li>
          ))}
          {s.delegations.length === 0 ? (
            <li className="text-stone-500">No specialized delegations yet</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "negotiation") {
    return (
      <StudioCard>
        <ul className="space-y-4 text-[12px]">
          {s.negotiations.map((n) => (
            <li key={n.id}>
              <p className="text-stone-100">
                {n.topic}{" "}
                <span className="text-stone-500">
                  [{n.status}] · {n.scope}
                </span>
              </p>
              <p className="text-rose-300/80">{n.issue}</p>
              <p className="text-emerald-300/80">{n.supervisorRuling}</p>
              <ul className="mt-1 text-stone-500">
                {n.messages.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "recovery") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Engine · {s.recovery.engineStatus}
          </p>
          <ul className="mt-3 space-y-3 text-[12px]">
            {s.recovery.checkpoints.map((c) => (
              <li key={c.id}>
                <p className="text-stone-100">{c.workerId}</p>
                <p className="text-stone-400">
                  file={c.lastFile ?? "—"} · artifact={c.lastArtifact ?? "—"} ·
                  package={c.lastPackage ?? "—"} · test={c.lastTest ?? "—"}
                </p>
                <p className="text-emerald-300/70">
                  resume without full restart:{" "}
                  {String(c.canResumeWithoutFullRestart)}
                </p>
              </li>
            ))}
          </ul>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Active checkpoint
          </p>
          {s.recovery.active ? (
            <ul className="mt-3 list-disc pl-5 text-[12px] text-stone-300">
              {s.recovery.active.resumeInstructions.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[12px] text-stone-500">None</p>
          )}
        </StudioCard>
      </div>
    );
  }

  if (tab === "graph") {
    return (
      <StudioCard>
        <pre className="max-h-96 overflow-auto text-[11px] text-stone-400">
          {s.executionGraph.mermaid}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "timeline") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.timeline.map((t) => (
            <li key={t.id} className="flex gap-3">
              <span className="w-12 shrink-0 font-mono text-amber-200/90">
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
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <ul className="space-y-2 text-[12px] text-stone-300">
            <li>Retries: {s.metrics.retries}</li>
            <li>Failures: {s.metrics.failures}</li>
            <li>Recoveries: {s.metrics.recoveries}</li>
            <li>Idle minutes: {s.metrics.idleMinutes}</li>
            <li>Blocked minutes: {s.metrics.blockedMinutes}</li>
            <li>Throughput: {s.metrics.throughput}</li>
            <li>Collaboration score: {s.metrics.collaborationScore}</li>
          </ul>
        </StudioCard>
        <StudioCard>
          <ul className="space-y-2 text-[12px] text-stone-400">
            {s.metrics.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </StudioCard>
      </div>
    );
  }

  if (tab === "insights") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.insights.map((i) => (
            <li key={i.id}>
              <p className="text-stone-100">{i.title}</p>
              <p className="text-stone-400">{i.detail}</p>
              {i.prevention ? (
                <p className="text-emerald-300/80">Prevent: {i.prevention}</p>
              ) : null}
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
              run(() => exportExecutionOsSession(session.id, format))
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
