"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportKnowledgeGraphSession,
  getKnowledgeGraphOverview,
  refreshKnowledgeGraph,
  searchKnowledgeGraph,
} from "@/lib/knowledge-graph/actions";
import type {
  KnowledgeGraphOverview,
  KnowledgeGraphPayload,
  SearchHit,
} from "@/lib/knowledge-graph";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "graph", label: "Knowledge Graph" },
  { id: "patterns", label: "Patterns" },
  { id: "reusable", label: "Reusable Modules" },
  { id: "memory", label: "AI Memory" },
  { id: "history", label: "Project History" },
  { id: "architecture", label: "Architecture Library" },
  { id: "decisions", label: "Decision Library" },
  { id: "search", label: "Engineering Search" },
  { id: "insights", label: "Insights" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const KnowledgeGraphView = memo(function KnowledgeGraphView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<KnowledgeGraphOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("graph");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  const refresh = useCallback(async () => {
    setData(await getKnowledgeGraphOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getKnowledgeGraphOverview(projectId)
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
        {error ?? "Knowledge Graph unavailable"}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Persistent Intelligence"
        title="AI Memory & Knowledge Graph"
        description="Cross-project memory — patterns, reusable modules, architecture library, and experience hints. AI improves instead of only generating."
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
          onClick={() => run(() => refreshKnowledgeGraph(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Refresh Knowledge Graph
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Memory v"
          value={String(data.memoryStats.version)}
        />
        <MetricTile
          label="Nodes"
          value={String(data.memoryStats.nodeCount)}
        />
        <MetricTile
          label="Edges"
          value={String(data.memoryStats.edgeCount)}
        />
        <MetricTile
          label="Projects"
          value={String(data.memoryStats.projectCount)}
        />
        <MetricTile
          label="Patterns"
          value={String(session?.snapshot.stats.patternCount ?? "—")}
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
  busy,
  run,
  query,
  setQuery,
  hits,
  setHits,
}: {
  tab: TabId;
  session: KnowledgeGraphPayload | null;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  query: string;
  setQuery: (v: string) => void;
  hits: SearchHit[];
  setHits: (h: SearchHit[]) => void;
}) {
  if (!session && tab !== "search") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No knowledge snapshot yet. Refresh after Project Specification exists.
        </p>
      </StudioCard>
    );
  }

  if (tab === "search") {
    return (
      <StudioCard>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search architecture, modules, decisions…"
            className="flex-1 rounded-lg bg-white/[0.04] px-3 py-2 text-[12px] text-stone-200 ring-1 ring-white/10"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setHits(await searchKnowledgeGraph(query));
              })
            }
            className="rounded-full bg-stone-100 px-4 py-2 text-[12px] text-stone-950 disabled:opacity-50"
          >
            Search
          </button>
        </div>
        <ul className="mt-4 space-y-2 text-[12px] text-stone-300">
          {(hits.length
            ? hits
            : session?.snapshot.searchIndex ?? []
          ).map((h) => (
            <li key={h.id}>
              <span className="text-stone-100">{h.label}</span>{" "}
              <span className="text-stone-500">
                [{h.kind}] {h.projectName ?? ""}
              </span>
              <p className="text-stone-500">{h.snippet}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (!session) return null;
  const s = session.snapshot;

  if (tab === "graph") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Connected knowledge
          </p>
          <ul className="mt-3 max-h-96 space-y-2 overflow-auto">
            {s.nodes.slice(0, 40).map((n) => (
              <li
                key={n.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2"
              >
                <p className="text-[13px] text-stone-100">{n.label}</p>
                <p className="mt-0.5 text-[11px] text-stone-500">
                  {n.kind}
                  {n.projectName ? ` · ${n.projectName}` : ""}
                  {n.successScore != null
                    ? ` · score ${n.successScore}`
                    : ""}
                </p>
                {n.tags.length ? (
                  <p className="mt-1 text-[10px] text-stone-600">
                    {n.tags.slice(0, 5).join(" · ")}
                  </p>
                ) : null}
              </li>
            ))}
            {s.nodes.length === 0 ? (
              <li className="text-[12px] text-stone-500">No nodes indexed yet</li>
            ) : null}
          </ul>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Experience (before Cursor continues)
          </p>
          <ul className="mt-3 space-y-3 text-[12px]">
            {s.experienceHints.slice(0, 8).map((h) => (
              <li key={h.id}>
                <p className="text-rose-300/90">Last time: {h.pastFailure}</p>
                <p className="text-emerald-300/80">Prevent: {h.prevention}</p>
              </li>
            ))}
            {s.experienceHints.length === 0 ? (
              <li className="text-stone-500">No prior failure hints yet</li>
            ) : null}
          </ul>
        </StudioCard>
        <StudioCard className="lg:col-span-2">
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Architecture map
          </p>
          <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-black/30 p-3 text-[11px] text-stone-400">
            {s.engineeringGraph.mermaid}
          </pre>
        </StudioCard>
      </div>
    );
  }

  if (tab === "patterns") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.patterns.map((p) => (
            <li key={p.id}>
              <p className="text-stone-100">
                {p.name}{" "}
                <span className="text-stone-500">
                  ×{p.occurrences} · {p.successRate}%
                </span>
              </p>
              <p className="text-stone-400">{p.recommendation}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "reusable") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.reusableBlocks.map((b) => (
          <StudioCard key={b.id}>
            <p className="text-[14px] text-stone-100">{b.name}</p>
            <p className="mt-1 text-[12px] text-stone-400">{b.summary}</p>
            <p className="mt-2 text-[11px] text-stone-500">
              success {b.successRate}% · {b.projectIds.length} projects
            </p>
          </StudioCard>
        ))}
      </div>
    );
  }

  if (tab === "memory") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.experienceHints.map((h) => (
            <li key={h.id}>
              <span className="text-amber-200">[{h.severity}]</span>{" "}
              <span className="text-stone-200">{h.pastFailure}</span>
              <p className="text-stone-500">{h.prevention}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "history") {
    return (
      <StudioCard>
        <ul className="max-h-[28rem] space-y-2 overflow-y-auto text-[12px]">
          {s.nodes.map((n) => (
            <li key={n.id}>
              <span className="text-stone-500">[{n.kind}]</span>{" "}
              <span className="text-stone-200">{n.label}</span>
              {n.projectName ? (
                <span className="text-stone-500"> · {n.projectName}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "architecture") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {s.architectureLibrary.map((a) => (
            <li key={a.id}>
              <p className="text-stone-100">
                {a.pattern}{" "}
                <span className="text-stone-500">
                  · {a.projectCount} projects · {a.successRate}%
                </span>
              </p>
              <p className="text-stone-400">{a.recommendation}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "decisions") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px]">
          {s.decisionLibrary.map((d) => (
            <li key={d.id}>
              <span className="text-stone-500">[{d.kind}]</span>{" "}
              <span className="text-stone-200">{d.label}</span>
            </li>
          ))}
        </ul>
      </StudioCard>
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
            </li>
          ))}
          {s.duplicates.slice(0, 10).map((d) => (
            <li key={d.id}>
              <p className="text-amber-200">{d.suggestion}</p>
              <p className="text-stone-500">
                {d.moduleLabel} ≈ {d.matchProjectName} ({d.similarity}%)
              </p>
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
              run(() => exportKnowledgeGraphSession(session.id, format))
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
