"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  abortProductGenerator,
  commentProductGenerator,
  executeProductGenerator,
  getProductGeneratorOverview,
  openProductGeneratorSession,
  resumeProductGenerator,
  retryProductGenerator,
  rollbackProductGenerator,
} from "@/lib/product-generator/actions";
import type {
  ProductGenerationSessionPayload,
  ProductGeneratorOverview,
} from "@/lib/product-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "execution_graph", label: "Execution Graph" },
  { id: "generators", label: "Generators" },
  { id: "artifacts", label: "Artifacts" },
  { id: "progress", label: "Progress" },
  { id: "dependencies", label: "Dependencies" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "audit", label: "Audit" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ProductGeneratorView = memo(function ProductGeneratorView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ProductGeneratorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getProductGeneratorOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getProductGeneratorOverview(projectId)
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
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-stone-400">
        {error ?? "Product Generator unavailable."}
      </div>
    );
  }

  const planReady = data.buildPlanStatus === "approved";
  const session = data.current;

  return (
    <div className="relative min-h-dvh bg-[#070707] text-stone-50">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Product Generator
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] tracking-[-0.04em]">
              {data.startupName}
            </h1>
            <p className="mt-3 max-w-2xl text-[14px] text-stone-500">
              Generation kernel — registry, execution, artifacts, cache, and
              audit. No software or prompts in this sprint.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !planReady}
              onClick={() => void run(() => openProductGeneratorSession(projectId))}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              {session ? "Rebuild kernel" : "Open kernel"}
            </button>
            <button
              type="button"
              disabled={busy || !session}
              onClick={() =>
                void run(() => executeProductGenerator(session!.id))
              }
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
            >
              Execute
            </button>
            <button
              type="button"
              disabled={busy || !session}
              onClick={() => void run(() => retryProductGenerator(session!.id))}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Retry
            </button>
            <button
              type="button"
              disabled={busy || !session}
              onClick={() =>
                void run(() => resumeProductGenerator(session!.id))
              }
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Resume
            </button>
            <button
              type="button"
              disabled={busy || !session}
              onClick={() =>
                void run(() => rollbackProductGenerator(session!.id))
              }
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Rollback
            </button>
            <button
              type="button"
              disabled={busy || !session}
              onClick={() => void run(() => abortProductGenerator(session!.id))}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
            >
              Abort
            </button>
          </div>
        </div>

        {!planReady ? (
          <div className="mb-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
            Approve a Build Plan before opening the Product Generator kernel.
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
            {!session ? (
              <p className="text-[14px] text-stone-500">
                Open the kernel to register generators and prepare execution.
              </p>
            ) : (
              <>
                {tab === "overview" ? <Overview session={session} /> : null}
                {tab === "execution_graph" ? <Graph session={session} /> : null}
                {tab === "generators" ? <Generators session={session} /> : null}
                {tab === "artifacts" ? <Artifacts session={session} /> : null}
                {tab === "progress" ? <Progress session={session} /> : null}
                {tab === "dependencies" ? (
                  <Dependencies session={session} />
                ) : null}
                {tab === "validation" ? <Validation session={session} /> : null}
                {tab === "history" ? (
                  <History
                    session={session}
                    comment={comment}
                    onCommentChange={setComment}
                    busy={busy}
                    onComment={() =>
                      void run(async () => {
                        await commentProductGenerator(
                          session.id,
                          comment.trim(),
                        );
                        setComment("");
                      })
                    }
                  />
                ) : null}
                {tab === "audit" ? <Audit session={session} /> : null}
                {tab === "export" ? <Export session={session} /> : null}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
});

function Overview({ session }: { session: ProductGenerationSessionPayload }) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Kernel"
        title={`Generation Session v${session.version}`}
        description="Infrastructure-only execution kernel"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Status" value={session.status} />
        <MetricTile
          label="Progress"
          value={`${session.progress.overallPercent}%`}
        />
        <MetricTile
          label="Generators"
          value={String(session.registry.length)}
        />
        <MetricTile
          label="Artifacts"
          value={String(session.artifacts.length)}
        />
        <MetricTile
          label="Cache entries"
          value={String(session.cache.length)}
        />
      </div>
      <StudioCard>
        <Field label="Context checksum" value={session.contextChecksum} />
        <Field
          label="Build plan"
          value={`${session.buildPlanId} @ v${session.buildPlanVersion}`}
        />
        <Field
          label="Critical path"
          value={session.executionGraph.criticalPath.join(" → ")}
        />
      </StudioCard>
    </div>
  );
}

function Graph({ session }: { session: ProductGenerationSessionPayload }) {
  return (
    <div className="space-y-3">
      {session.executionGraph.nodes.map((n) => (
        <StudioCard key={n.id}>
          <p className="text-[15px] text-stone-50">{n.id}</p>
          <p className="mt-2 text-[13px] text-stone-400">
            depends on: {n.dependsOn.join(", ") || "—"}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Generators({ session }: { session: ProductGenerationSessionPayload }) {
  return (
    <div className="space-y-3">
      {session.registry.map((g) => {
        const state = session.nodes.find((n) => n.generatorId === g.id);
        return (
          <StudioCard key={g.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{g.id}</Pill>
              <Pill>{g.status}</Pill>
              <Pill>{state?.status ?? "pending"}</Pill>
              <Pill>{`v${g.version}`}</Pill>
            </div>
            <p className="mt-3 text-[14px] text-stone-100">{g.label}</p>
            <p className="mt-2 text-[12px] text-stone-500">
              deps: {g.dependencies.join(", ") || "—"}
            </p>
          </StudioCard>
        );
      })}
    </div>
  );
}

function Artifacts({ session }: { session: ProductGenerationSessionPayload }) {
  if (session.artifacts.length === 0) {
    return (
      <p className="text-[13px] text-stone-500">
        No artifacts yet — execute the kernel to produce kernel markers.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {session.artifacts.map((a) => (
        <StudioCard key={a.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{a.type}</Pill>
            <Pill>{a.generatorId}</Pill>
            <Pill>{a.status}</Pill>
          </div>
          <p className="mt-3 text-[13px] text-stone-300">{a.id}</p>
          <p className="mt-1 text-[12px] text-stone-500">
            checksum {a.checksum} · {a.payloadRef}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Progress({ session }: { session: ProductGenerationSessionPayload }) {
  const p = session.progress;
  return (
    <StudioCard>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Overall" value={`${p.overallPercent}%`} />
        <MetricTile label="Phase" value={`${p.phasePercent}%`} />
        <MetricTile
          label="Critical path"
          value={`${p.criticalPathPercent}%`}
        />
        <MetricTile
          label="ETA ms"
          value={String(p.estimatedRemainingMs)}
        />
      </div>
      <p className="mt-4 text-[13px] text-stone-400">
        Completed {p.completedCount} / {p.totalCount}
      </p>
    </StudioCard>
  );
}

function Dependencies({
  session,
}: {
  session: ProductGenerationSessionPayload;
}) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field
          label="Critical path"
          value={session.executionGraph.criticalPath.join(" → ")}
        />
      </StudioCard>
      {session.executionGraph.parallelGroups.map((g) => (
        <StudioCard key={g.id}>
          <p className="text-[15px] text-stone-50">{g.id}</p>
          <p className="mt-2 text-[13px] text-stone-400">
            {g.generators.join(", ")}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Validation({
  session,
}: {
  session: ProductGenerationSessionPayload;
}) {
  if (session.validation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {session.validation.map((v) => (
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
  session,
  comment,
  onCommentChange,
  onComment,
  busy,
}: {
  session: ProductGenerationSessionPayload;
  comment: string;
  onCommentChange: (v: string) => void;
  onComment: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <ul className="space-y-2">
          {[...session.history].reverse().map((h) => (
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
          placeholder="Add a comment"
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

function Audit({ session }: { session: ProductGenerationSessionPayload }) {
  return (
    <div className="space-y-3">
      {[...session.audit].reverse().map((a) => (
        <StudioCard key={a.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{a.action}</Pill>
            {a.generatorId ? <Pill>{a.generatorId}</Pill> : null}
          </div>
          <p className="mt-3 text-[12px] text-stone-500">
            {a.createdAt} · {a.actor}
            {a.durationMs != null ? ` · ${a.durationMs}ms` : ""}
          </p>
          {a.errors.length ? (
            <p className="mt-2 text-[13px] text-red-200">
              {a.errors.join("; ")}
            </p>
          ) : null}
        </StudioCard>
      ))}
    </div>
  );
}

function Export({ session }: { session: ProductGenerationSessionPayload }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `product-generator-v${session.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button
      type="button"
      onClick={download}
      className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
    >
      Export kernel session JSON
    </button>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3 first:mt-0">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 text-[13px] text-stone-300">{value}</p>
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
