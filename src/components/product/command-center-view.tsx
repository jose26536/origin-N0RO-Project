"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Inbox,
  MessageSquare,
  Play,
  Radio,
  Search,
  Sparkles,
} from "lucide-react";
import { getLiveOsOverview } from "@/lib/product/actions";
import type {
  ActivityEvent,
  ConversationMessage,
  LiveOsOverview,
  LiveSearchHit,
  NotificationItem,
} from "@/lib/product/types";
import { filterLiveSearch } from "@/lib/product/search";
import { DashboardSkeleton, EmptyState } from "@/components/brain/studio/ui";
import { ActivityTimeline } from "@/components/product/timeline";
import {
  GhostButton,
  InteractiveCard,
  PrimaryButton,
  SectionHeader,
  StatusPill,
} from "@/components/product/primitives";
import { formatWorkerElapsed } from "@/components/product/system-status-bar";

type TabId =
  | "home"
  | "activity"
  | "inbox"
  | "conversations"
  | "replay"
  | "search"
  | "knowledge";

const TABS: Array<{ id: TabId; label: string; icon: typeof Radio }> = [
  { id: "home", label: "Command", icon: Sparkles },
  { id: "activity", label: "Activity", icon: Radio },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "conversations", label: "AI Bus", icon: MessageSquare },
  { id: "replay", label: "Replay", icon: Play },
  { id: "search", label: "Search", icon: Search },
  { id: "knowledge", label: "Knowledge", icon: Bot },
];

export function CommandCenterView({
  projectId,
  onNavigate,
  live: liveProp = null,
  onLive,
  initialTab = "home",
  onTabChange,
}: {
  projectId: string;
  onNavigate: (mode: string) => void;
  live?: LiveOsOverview | null;
  onLive?: (live: LiveOsOverview | null) => void;
  initialTab?: TabId;
  onTabChange?: (tab: TabId) => void;
}) {
  const [localLive, setLocalLive] = useState<LiveOsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [convFilter, setConvFilter] = useState("");
  const [replayIdx, setReplayIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);

  const live = liveProp ?? localLive;
  const loading = live == null && error == null;
  const tab = initialTab;

  const selectTab = (next: TabId) => {
    onTabChange?.(next);
  };

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const data = await getLiveOsOverview(projectId);
      setLocalLive(data);
      onLive?.(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Live OS");
    } finally {
      setBusy(false);
    }
  }, [projectId, onLive]);

  useEffect(() => {
    if (liveProp != null) return;
    let cancelled = false;
    void getLiveOsOverview(projectId)
      .then((data) => {
        if (cancelled) return;
        setLocalLive(data);
        onLive?.(data);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load Live OS");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, liveProp, onLive]);

  useEffect(() => {
    if (!playing || !live?.replay.length) return;
    const id = window.setInterval(() => {
      setReplayIdx((i) => {
        if (i >= live.replay.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [playing, live?.replay.length, live?.replay]);

  const searchHits = useMemo(() => {
    if (!live) return [] as LiveSearchHit[];
    return filterLiveSearch(live.searchIndex, query);
  }, [live, query]);

  const filteredConversations = useMemo(() => {
    if (!live) return [] as ConversationMessage[];
    const q = convFilter.trim().toLowerCase();
    if (!q) return live.conversations;
    return live.conversations.filter((m) =>
      m.searchableText.toLowerCase().includes(q),
    );
  }, [live, convFilter]);

  if (loading) {
    return (
      <div className="p-6">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!live) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <EmptyState
          title="Command Center unavailable"
          description={error ?? "No live execution state for this project yet."}
        />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Operational home"
        title="Command Center"
        description="What NORO is doing now — lifecycle, workers, blockers, and the next move from stored execution state."
        action={
          <GhostButton onClick={() => void load()} disabled={busy}>
            Refresh
          </GhostButton>
        }
      />

      {error ? (
        <p className="mb-4 text-[13px] text-rose-300" role="alert">
          {error}
        </p>
      ) : null}

      <LifecycleStrip
        stages={live.lifecycle}
        onOpen={(mode) => mode && onNavigate(mode)}
      />

      <div className="mt-6 flex flex-wrap gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] transition ${
                active
                  ? "bg-gradient-to-r from-[rgba(168,85,247,0.35)] to-[rgba(110,168,255,0.2)] text-white"
                  : "text-[#9b98a8] hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="mt-6"
        >
          {tab === "home" ? (
            <HomePanel live={live} onNavigate={onNavigate} />
          ) : null}
          {tab === "activity" ? (
            <ActivityPanel events={live.activity} onNavigate={onNavigate} />
          ) : null}
          {tab === "inbox" ? (
            <InboxPanel items={live.notifications} onNavigate={onNavigate} />
          ) : null}
          {tab === "conversations" ? (
            <ConversationsPanel
              messages={filteredConversations}
              filter={convFilter}
              setFilter={setConvFilter}
            />
          ) : null}
          {tab === "replay" ? (
            <ReplayPanel
              events={live.replay}
              index={replayIdx}
              playing={playing}
              onPlay={() => {
                setReplayIdx(0);
                setPlaying(true);
              }}
              onPause={() => setPlaying(false)}
              onSeek={setReplayIdx}
              onNavigate={onNavigate}
            />
          ) : null}
          {tab === "search" ? (
            <SearchPanel
              query={query}
              setQuery={setQuery}
              hits={searchHits}
              onNavigate={onNavigate}
            />
          ) : null}
          {tab === "knowledge" ? (
            <KnowledgePanel live={live} onNavigate={onNavigate} />
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function LifecycleStrip({
  stages,
  onOpen,
}: {
  stages: LiveOsOverview["lifecycle"];
  onOpen: (mode: string | null) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4">
      <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
        Project lifecycle
      </p>
      <ol className="flex min-w-max items-stretch gap-2">
        {stages.map((stage, i) => (
          <li key={stage.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen(stage.hrefMode)}
              disabled={!stage.hrefMode}
              className={`min-w-[128px] rounded-xl border px-3 py-2.5 text-left transition ${
                stage.active
                  ? "border-[rgba(168,85,247,0.45)] bg-[rgba(168,85,247,0.12)]"
                  : stage.done
                    ? "border-emerald-500/25 bg-emerald-500/5"
                    : "border-white/[0.08] bg-white/[0.02]"
              }`}
            >
              <p className="text-[12px] font-medium text-white">{stage.label}</p>
              <p className="mt-1 text-[10px] text-[#9b98a8]">{stage.statusLabel}</p>
            </button>
            {i < stages.length - 1 ? (
              <span className="text-[#6b7280]" aria-hidden>
                →
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

function HomePanel({
  live,
  onNavigate,
}: {
  live: LiveOsOverview;
  onNavigate: (mode: string) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <InteractiveCard className="lg:col-span-2">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#a855f7]">
          What should I do next?
        </p>
        <p className="mt-3 text-[1.25rem] font-semibold tracking-tight text-white">
          {live.nextAction}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {live.nextActionMode ? (
            <PrimaryButton onClick={() => onNavigate(live.nextActionMode!)}>
              Open next module
            </PrimaryButton>
          ) : null}
          <GhostButton onClick={() => onNavigate("control_center")}>
            Control Center
          </GhostButton>
          <GhostButton onClick={() => onNavigate("execution_os")}>
            Execution OS
          </GhostButton>
        </div>
      </InteractiveCard>

      <InteractiveCard>
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Now
        </p>
        <dl className="mt-3 space-y-2.5 text-[12px]">
          <Row label="Project" value={live.startupName} />
          <Row label="Sprint" value={live.currentSprint ?? "—"} />
          <Row label="Execution" value={live.currentExecution ?? "—"} />
          <Row label="Validation" value={live.validationSummary ?? "—"} />
          <Row label="Recovery" value={live.recoveryState ?? "—"} />
          <Row
            label="Production"
            value={
              live.productionReady == null
                ? "—"
                : live.productionReady
                  ? `Ready · ${live.productionScore ?? "—"}`
                  : `Not ready · ${live.productionScore ?? "—"}`
            }
          />
        </dl>
      </InteractiveCard>

      <InteractiveCard className="lg:col-span-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
            Current blockers
          </p>
          {live.blockers.length ? (
            <StatusPill label={`${live.blockers.length} open`} tone="warn" />
          ) : (
            <StatusPill label="Clear" tone="ok" />
          )}
        </div>
        {live.blockers.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">No recorded blockers.</p>
        ) : (
          <ul className="space-y-2">
            {live.blockers.map((b) => (
              <li
                key={b}
                className="flex items-start gap-2 text-[13px] text-[#c4c2d0]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                {b}
              </li>
            ))}
          </ul>
        )}
      </InteractiveCard>

      <InteractiveCard className="lg:col-span-3">
        <p className="mb-4 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          AI workers
        </p>
        {live.workers.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">
            No worker sessions recorded yet. Launch Control Center or Execution OS
            when packages are ready.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {live.workers.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-white">{w.name}</p>
                  <StatusPill
                    label={w.status}
                    tone={
                      ["failed", "blocked"].includes(w.status)
                        ? "bad"
                        : ["working", "running", "active", "review"].includes(
                              w.status,
                            )
                          ? "live"
                          : "neutral"
                    }
                  />
                </div>
                <dl className="mt-2 space-y-1.5 text-[11px] text-[#9b98a8]">
                  <Row label="Task" value={w.currentTask ?? "—"} />
                  <Row label="Module" value={w.currentModule ?? "—"} />
                  <Row label="Elapsed" value={formatWorkerElapsed(w.elapsedMs)} />
                  <Row label="Last" value={w.lastCompletedAction ?? "—"} />
                  <Row
                    label="Queue"
                    value={w.queuePosition != null ? `#${w.queuePosition}` : "—"}
                  />
                  <Row
                    label="Deps"
                    value={w.dependencies.length ? w.dependencies.join(", ") : "—"}
                  />
                  <Row label="Next" value={w.expectedNext ?? "—"} />
                </dl>
              </div>
            ))}
          </div>
        )}
      </InteractiveCard>

      <InteractiveCard className="lg:col-span-2">
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Production readiness
        </p>
        {live.readiness.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">
            No production validation yet. Open Production Factory after implementation.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {live.readiness.map((d) => (
              <ReadinessBar key={d.id} label={d.label} score={d.score} note={d.note} />
            ))}
          </div>
        )}
      </InteractiveCard>

      <InteractiveCard>
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Module pulse
        </p>
        <ul className="space-y-2">
          {live.modules.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => onNavigate(m.hrefMode)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] hover:bg-white/[0.04]"
              >
                <span className="text-white">{m.label}</span>
                <StatusPill
                  label={m.status ?? "—"}
                  tone={
                    m.status === "running"
                      ? "live"
                      : m.status === "approved" || m.status === "completed"
                        ? "ok"
                        : m.status === "failed"
                          ? "bad"
                          : "neutral"
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      </InteractiveCard>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-[#6b7280]">{label}</dt>
      <dd className="truncate text-right text-[#c4c2d0]">{value}</dd>
    </div>
  );
}

function ReadinessBar({
  label,
  score,
  note,
}: {
  label: string;
  score: number;
  note: string;
}) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
        <span className="text-white">{label}</span>
        <span className="text-[#9b98a8]">{pct}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#a855f7] to-[#6ea8ff]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-[10px] text-[#6b7280]">{note}</p>
    </div>
  );
}

function ActivityPanel({
  events,
  onNavigate,
}: {
  events: ActivityEvent[];
  onNavigate: (mode: string) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <ActivityTimeline
        title="System activity"
        items={events.slice(0, 80).map((e) => ({
          id: e.id,
          title: e.title,
          detail: `${e.actor} · ${e.detail}`,
          at: e.at,
          tone:
            e.category === "recovery" || e.category === "validation"
              ? "warn"
              : e.category === "ai_message"
                ? "live"
                : e.title.toLowerCase().includes("fail")
                  ? "bad"
                  : e.title.toLowerCase().includes("approv")
                    ? "ok"
                    : "neutral",
        }))}
        emptyLabel="No audit events recorded yet."
      />
      <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4">
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Jump
        </p>
        <div className="flex flex-col gap-2">
          {[
            "control_center",
            "execution_os",
            "ai_factory",
            "production_factory",
            "knowledge_graph",
          ].map((m) => (
            <GhostButton key={m} onClick={() => onNavigate(m)}>
              {m.replace(/_/g, " ")}
            </GhostButton>
          ))}
        </div>
      </div>
    </div>
  );
}

function InboxPanel({
  items,
  onNavigate,
}: {
  items: NotificationItem[];
  onNavigate: (mode: string) => void;
}) {
  if (!items.length) {
    return (
      <EmptyState
        title="Inbox empty"
        description="Notifications appear from real approvals, failures, reviews, and recovery events."
      />
    );
  }
  return (
    <ul className="space-y-2">
      {items.map((n) => (
        <li key={n.id}>
          <InteractiveCard
            onClick={() => n.hrefMode && onNavigate(n.hrefMode)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-white">{n.title}</p>
                <p className="mt-1 text-[12px] text-[#9b98a8]">{n.detail}</p>
                <p className="mt-2 text-[10px] text-[#6b7280]">
                  {new Date(n.at).toLocaleString()}
                </p>
              </div>
              <StatusPill label={n.tone} tone={n.tone} />
            </div>
          </InteractiveCard>
        </li>
      ))}
    </ul>
  );
}

function ConversationsPanel({
  messages,
  filter,
  setFilter,
}: {
  messages: ConversationMessage[];
  filter: string;
  setFilter: (v: string) => void;
}) {
  return (
    <div>
      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter Cursor · Claude · QA · GitHub…"
        aria-label="Filter AI conversations"
        className="mb-4 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[13px] text-white outline-none placeholder:text-[#6b7280] focus:border-[rgba(168,85,247,0.4)]"
      />
      {messages.length === 0 ? (
        <EmptyState
          title="No bus messages"
          description="Agent messages appear when Execution OS or Control Center records communication."
        />
      ) : (
        <ol className="relative space-y-4 border-l border-white/[0.08] pl-5">
          {messages.map((m) => (
            <li key={m.id} className="relative">
              <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-[#a855f7]" />
              <p className="text-[12px] font-medium text-[#c4b5fd]">
                {m.from} → {m.to}
              </p>
              <p className="mt-0.5 text-[13px] text-white">{m.type}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#9b98a8]">
                {m.payload}
              </p>
              <p className="mt-1 text-[10px] text-[#6b7280]">
                {m.sprintName ? `${m.sprintName} · ` : ""}
                {new Date(m.at).toLocaleString()}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ReplayPanel({
  events,
  index,
  playing,
  onPlay,
  onPause,
  onSeek,
  onNavigate,
}: {
  events: ActivityEvent[];
  index: number;
  playing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (i: number) => void;
  onNavigate: (mode: string) => void;
}) {
  if (!events.length) {
    return (
      <EmptyState
        title="Nothing to replay"
        description="Replay uses the audit timeline once sessions produce history."
      />
    );
  }
  const visible = events.slice(0, index + 1);
  const current = events[index];
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <ActivityTimeline
        title="Execution replay"
        items={visible.map((e) => ({
          id: e.id,
          title: e.title,
          detail: e.detail,
          at: e.at,
          tone: e.id === current?.id ? "live" : "neutral",
        }))}
      />
      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Controls
        </p>
        <div className="flex flex-wrap gap-2">
          {playing ? (
            <GhostButton onClick={onPause}>Pause</GhostButton>
          ) : (
            <PrimaryButton onClick={onPlay}>Play from start</PrimaryButton>
          )}
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, events.length - 1)}
          value={index}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="w-full"
          aria-label="Replay position"
        />
        <p className="text-[12px] text-[#9b98a8]">
          {index + 1} / {events.length}
        </p>
        {current?.hrefMode ? (
          <GhostButton onClick={() => onNavigate(current.hrefMode!)}>
            Open source module
          </GhostButton>
        ) : null}
      </div>
    </div>
  );
}

function SearchPanel({
  query,
  setQuery,
  hits,
  onNavigate,
}: {
  query: string;
  setQuery: (v: string) => void;
  hits: LiveSearchHit[];
  onNavigate: (mode: string) => void;
}) {
  return (
    <div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search projects, entities, requirements, workers, messages…"
        aria-label="Global search"
        className="mb-4 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[13px] text-white outline-none placeholder:text-[#6b7280] focus:border-[rgba(168,85,247,0.4)]"
        autoFocus
      />
      <ul className="space-y-2">
        {hits.map((h) => (
          <li key={h.id}>
            <InteractiveCard
              onClick={() => h.hrefMode && onNavigate(h.hrefMode)}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-white">{h.label}</p>
                  <p className="mt-1 text-[12px] text-[#9b98a8]">{h.snippet}</p>
                </div>
                <StatusPill label={h.kind} tone="neutral" />
              </div>
            </InteractiveCard>
          </li>
        ))}
      </ul>
      {hits.length === 0 ? (
        <p className="mt-4 text-[13px] text-[#9b98a8]">No matches in stored data.</p>
      ) : null}
    </div>
  );
}

function KnowledgePanel({
  live,
  onNavigate,
}: {
  live: LiveOsOverview;
  onNavigate: (mode: string) => void;
}) {
  const k = live.knowledge;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InteractiveCard>
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Memory
        </p>
        <dl className="grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <dt className="text-[#6b7280]">Nodes</dt>
            <dd className="text-white">{k.nodeCount}</dd>
          </div>
          <div>
            <dt className="text-[#6b7280]">Edges</dt>
            <dd className="text-white">{k.edgeCount}</dd>
          </div>
          <div>
            <dt className="text-[#6b7280]">Patterns</dt>
            <dd className="text-white">{k.patternCount}</dd>
          </div>
          <div>
            <dt className="text-[#6b7280]">Projects</dt>
            <dd className="text-white">{k.projectCount}</dd>
          </div>
        </dl>
        <div className="mt-4">
          <GhostButton onClick={() => onNavigate("knowledge_graph")}>
            Open Knowledge Graph
          </GhostButton>
        </div>
      </InteractiveCard>

      <InteractiveCard>
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Connected projects
        </p>
        {k.connectedProjects.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">No linked projects in memory yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {k.connectedProjects.map((p) => (
              <li key={p}>
                <StatusPill label={p} tone="live" />
              </li>
            ))}
          </ul>
        )}
      </InteractiveCard>

      <InteractiveCard className="lg:col-span-2">
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Pattern reuse
        </p>
        {k.patterns.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">No detected patterns yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {k.patterns.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
              >
                <p className="text-[13px] font-medium text-white">{p.name}</p>
                <p className="mt-1 text-[11px] text-[#9b98a8]">
                  {p.category} · {p.occurrences}×
                  {p.successRate != null
                    ? ` · ${(p.successRate * 100).toFixed(0)}% success`
                    : ""}
                </p>
                <p className="mt-2 text-[12px] leading-relaxed text-[#c4c2d0]">
                  {p.recommendation}
                </p>
              </div>
            ))}
          </div>
        )}
      </InteractiveCard>

      <InteractiveCard className="lg:col-span-2">
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
          Reusable modules
        </p>
        {k.reusableModules.length === 0 ? (
          <p className="text-[13px] text-[#9b98a8]">No reusable modules indexed.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {k.reusableModules.map((m) => (
              <li
                key={m.id}
                className="rounded-xl border border-white/[0.08] px-3 py-2"
              >
                <p className="text-[13px] text-white">{m.label}</p>
                <p className="mt-1 text-[10px] text-[#6b7280]">
                  {m.tags.slice(0, 4).join(" · ") || "module"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </InteractiveCard>
    </div>
  );
}
