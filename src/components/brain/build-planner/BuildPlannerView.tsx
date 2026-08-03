"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  approveBuildPlanner,
  commentBuildPlanner,
  getBuildPlannerOverview,
  runBuildPlanner,
  transitionBuildPlanner,
} from "@/lib/actions/build-planner";
import type {
  BuildPlanPayload,
  BuildPlannerOverview,
} from "@/lib/build-planner";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "execution_graph", label: "Execution Graph" },
  { id: "dependency_matrix", label: "Dependency Matrix" },
  { id: "critical_path", label: "Critical Path" },
  { id: "parallel_tasks", label: "Parallel Tasks" },
  { id: "build_phases", label: "Build Phases" },
  { id: "milestones", label: "Milestones" },
  { id: "effort", label: "Effort" },
  { id: "risks", label: "Risks" },
  { id: "resources", label: "Resources" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const BuildPlannerView = memo(function BuildPlannerView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<BuildPlannerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getBuildPlannerOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getBuildPlannerOverview(projectId)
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

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await runBuildPlanner(projectId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Build Planner failed.");
    } finally {
      setBusy(false);
    }
  }, [projectId, refresh]);

  const transition = useCallback(
    async (to: "review" | "approved") => {
      if (!data?.current) return;
      setBusy(true);
      setError(null);
      try {
        if (to === "approved") {
          await approveBuildPlanner(data.current.id);
        } else {
          await transitionBuildPlanner(data.current.id, to);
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
      await commentBuildPlanner(data.current.id, comment.trim());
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
        {error ?? "Build Planner unavailable."}
      </div>
    );
  }

  const ctoReady = data.ctoReviewStatus === "approved";
  const engReady = data.engineeringSessionStatus === "approved";
  const plan = data.current;

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Engineering Build Planner
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Orchestrates execution order from the approved CTO decision set —
              no code, prompts, or technology choices.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !ctoReady || !engReady}
              onClick={() => void run()}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              {plan ? "Regenerate plan" : "Run planner"}
            </button>
            <button
              type="button"
              disabled={busy || !plan || plan.status !== "draft"}
              onClick={() => void transition("review")}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Send to review
            </button>
            <button
              type="button"
              disabled={
                busy ||
                !plan ||
                (plan.status !== "review" && plan.status !== "draft") ||
                plan.validation.some((v) => v.severity === "error")
              }
              onClick={() => void transition("approved")}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Approve plan
            </button>
          </div>
        </div>

        {!engReady || !ctoReady ? (
          <div className="mb-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
            Approve the Engineering Session and CTO Review before running Build
            Planner.
          </div>
        ) : null}

        {error ? (
          <div className="mb-6 rounded-2xl bg-red-500/10 px-4 py-3 text-[13px] text-red-200 ring-1 ring-red-500/20">
            {error}
          </div>
        ) : null}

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

        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {!plan ? (
              <p className="text-[14px] text-stone-500">
                Run the Build Planner to generate an execution plan for Product
                Generator.
              </p>
            ) : (
              <>
                {tab === "overview" ? <Overview plan={plan} /> : null}
                {tab === "execution_graph" ? <Graph plan={plan} /> : null}
                {tab === "dependency_matrix" ? <Matrix plan={plan} /> : null}
                {tab === "critical_path" ? <CriticalPath plan={plan} /> : null}
                {tab === "parallel_tasks" ? <Parallel plan={plan} /> : null}
                {tab === "build_phases" ? <Phases plan={plan} /> : null}
                {tab === "milestones" ? <Milestones plan={plan} /> : null}
                {tab === "effort" ? <Effort plan={plan} /> : null}
                {tab === "risks" ? <Risks plan={plan} /> : null}
                {tab === "resources" ? <Resources plan={plan} /> : null}
                {tab === "validation" ? <Validation plan={plan} /> : null}
                {tab === "history" ? (
                  <History
                    plan={plan}
                    comment={comment}
                    onCommentChange={setComment}
                    onComment={() => void postComment()}
                    busy={busy}
                  />
                ) : null}
                {tab === "export" ? <Export plan={plan} /> : null}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
});

function Overview({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Plan"
        title={`Build Plan v${plan.version}`}
        description={plan.diff.summary}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Status" value={plan.status} />
        <MetricTile
          label="Readiness"
          value={String(plan.executionReadiness)}
        />
        <MetricTile
          label="Phases"
          value={String(plan.phases.length)}
        />
        <MetricTile
          label="Critical path"
          value={String(plan.criticalPath.length)}
        />
        <MetricTile
          label="Validation"
          value={String(plan.validation.length)}
        />
      </div>
      <StudioCard>
        <List title="Evidence" items={plan.evidence} />
        <List title="Dependencies" items={plan.dependencies} />
        <List title="Review notes" items={plan.reviewNotes} />
      </StudioCard>
    </div>
  );
}

function Graph({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.executionGraph.nodes.map((n) => (
        <StudioCard key={n.id}>
          <p className="text-[15px] text-stone-50">{n.label}</p>
          <p className="mt-2 text-[13px] text-stone-400">
            depends on: {n.dependsOn.join(", ") || "—"}
          </p>
        </StudioCard>
      ))}
      <StudioCard>
        <List
          title="Edges"
          items={plan.executionGraph.edges.map(
            (e) => `${e.from} → ${e.to}`,
          )}
        />
      </StudioCard>
    </div>
  );
}

function Matrix({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.dependencyMatrix.map((row) => (
        <StudioCard key={row.packageId}>
          <p className="text-[15px] text-stone-50">{row.packageId}</p>
          <p className="mt-2 text-[12px] text-stone-500">
            depends_on: {row.dependsOn.join(", ") || "—"}
          </p>
          <p className="text-[12px] text-stone-500">
            required_before: {row.requiredBefore.join(", ") || "—"}
          </p>
          <p className="text-[12px] text-stone-500">
            parallel_with: {row.parallelWith.join(", ") || "—"}
          </p>
          <p className="text-[12px] text-stone-500">
            blocked_by: {row.blockedBy.join(", ") || "—"}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function CriticalPath({ plan }: { plan: BuildPlanPayload }) {
  return (
    <StudioCard>
      <p className="text-[18px] text-stone-50">
        {plan.criticalPath.join(" → ")}
      </p>
    </StudioCard>
  );
}

function Parallel({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.parallelGroups.map((g) => (
        <StudioCard key={g.id}>
          <p className="text-[15px] text-stone-50">{g.label}</p>
          <p className="mt-2 text-[13px] text-stone-400">
            {g.packages.join(", ")}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Phases({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.phases.map((p) => (
        <StudioCard key={p.id}>
          <p className="text-[15px] text-stone-50">
            Phase {p.order}: {p.name}
          </p>
          <p className="mt-2 text-[13px] text-stone-400">
            {p.packages.join(", ")}
          </p>
          <p className="mt-2 text-[12px] text-stone-500">
            {p.storyPoints} pts · {p.durationDays}d · {p.complexity} · risk{" "}
            {p.risk}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Milestones({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.milestones.map((m) => (
        <StudioCard key={m.id}>
          <p className="text-[15px] text-stone-50">{m.name}</p>
          <p className="mt-2 text-[13px] text-stone-400">{m.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Effort({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.effort.map((e) => {
        const phase = plan.phases.find((p) => p.id === e.phaseId);
        return (
          <StudioCard key={e.phaseId}>
            <p className="text-[15px] text-stone-50">
              {phase?.name ?? e.phaseId}
            </p>
            <p className="mt-2 text-[13px] text-stone-400">
              {e.storyPoints} pts · {e.durationDays}d · {e.complexity} ·{" "}
              {e.risk}
            </p>
          </StudioCard>
        );
      })}
    </div>
  );
}

function Risks({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {plan.riskTimeline.map((r) => (
          <StudioCard key={r.id}>
            <Pill>{r.kind.replace(/_/g, " ")}</Pill>
            <p className="mt-3 text-[14px] text-stone-100">{r.summary}</p>
          </StudioCard>
        ))}
      </div>
      <div className="space-y-3">
        {plan.bottlenecks.map((b) => (
          <StudioCard key={b.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{b.severity}</Pill>
              <Pill>{b.type.replace(/_/g, " ")}</Pill>
            </div>
            <p className="mt-3 text-[14px] text-stone-100">{b.summary}</p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

function Resources({ plan }: { plan: BuildPlanPayload }) {
  return (
    <div className="space-y-3">
      {plan.resources.map((r) => {
        const phase = plan.phases.find((p) => p.id === r.phaseId);
        return (
          <StudioCard key={r.phaseId}>
            <p className="text-[15px] text-stone-50">
              {phase?.name ?? r.phaseId}
            </p>
            <p className="mt-2 text-[13px] text-stone-400">
              BE {r.backendEngineers} · FE {r.frontendEngineers} · QA{" "}
              {r.qaEngineers} · DevOps {r.devops} · AI {r.aiEngineers} · Design{" "}
              {r.designers} · Product {r.product}
            </p>
          </StudioCard>
        );
      })}
    </div>
  );
}

function Validation({ plan }: { plan: BuildPlanPayload }) {
  if (plan.validation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {plan.validation.map((v) => (
        <StudioCard key={v.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{v.severity}</Pill>
            <Pill>{v.type.replace(/_/g, " ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{v.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function History({
  plan,
  comment,
  onCommentChange,
  onComment,
  busy,
}: {
  plan: BuildPlanPayload;
  comment: string;
  onCommentChange: (v: string) => void;
  onComment: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <ul className="space-y-2">
          {[...plan.history].reverse().map((h) => (
            <li key={h.id} className="text-[13px] text-stone-400">
              <span className="text-stone-200">{h.action}</span> — {h.note}
            </li>
          ))}
        </ul>
      </StudioCard>
      <div className="flex flex-wrap gap-2">
        <input
          value={comment}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="Add a review comment"
          className="min-w-[240px] flex-1 rounded-full bg-white/[0.04] px-4 py-2 text-[13px] text-stone-200 ring-1 ring-white/10 outline-none"
        />
        <button
          type="button"
          disabled={busy || !comment.trim()}
          onClick={onComment}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
        >
          Comment
        </button>
      </div>
    </div>
  );
}

function Export({ plan }: { plan: BuildPlanPayload }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `build-plan-v${plan.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button
      type="button"
      onClick={download}
      className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
    >
      Export Build Plan JSON
    </button>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4 first:mt-0">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {title}
      </p>
      <ul className="mt-2 space-y-1">
        {items.map((item) => (
          <li key={item} className="text-[13px] text-stone-400">
            — {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pill({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] capitalize text-stone-300 ring-1 ring-white/10">
      {children}
    </span>
  );
}
