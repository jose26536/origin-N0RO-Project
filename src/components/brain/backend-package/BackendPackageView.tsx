"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentBackendPackage,
  exportBackendPackageSession,
  getBackendPackageOverview,
  runBackendPackageGenerator,
} from "@/lib/backend-package/actions";
import type {
  BackendPackageOverview,
  BackendPackagePayload,
} from "@/lib/backend-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "architecture", label: "Architecture" },
  { id: "modules", label: "Modules" },
  { id: "dependencies", label: "Dependencies" },
  { id: "business_rules", label: "Business Rules" },
  { id: "commands", label: "Commands" },
  { id: "queries", label: "Queries" },
  { id: "events", label: "Events" },
  { id: "validation", label: "Validation" },
  { id: "roadmap", label: "Roadmap" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const BackendPackageView = memo(function BackendPackageView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<BackendPackageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getBackendPackageOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getBackendPackageOverview(projectId)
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
        {error ?? "Backend Package unavailable."}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Product Generator"
        title="Backend Package"
        description="Architecture package only — modules discovered from Domain Model, artifacts via UAG."
      />

      {error ? (
        <p className="mt-4 text-[13px] text-rose-400">{error}</p>
      ) : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <p className="text-[13px] text-amber-200">
            Generation blocked until prerequisites are approved:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
            {data.blockingIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => run(() => runBackendPackageGenerator(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Generate Backend Package
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Modules"
          value={String(session?.modules.length ?? 0)}
        />
        <MetricTile
          label="Readiness"
          value={session ? String(session.readiness.overall) : "—"}
        />
        <MetricTile
          label="Validation"
          value={String(session?.validation.length ?? 0)}
          hint="issues"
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
  session: BackendPackagePayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          Generate a Backend Package once all upstream packages and UAG are
          approved.
        </p>
      </StudioCard>
    );
  }

  if (tab === "overview") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <h3 className="text-[13px] font-medium text-stone-200">Package</h3>
          <dl className="mt-3 space-y-2 text-[12px] text-stone-400">
            <div className="flex justify-between gap-4">
              <dt>Version</dt>
              <dd className="text-stone-200">{session.version}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Domain Model</dt>
              <dd className="text-stone-200">v{session.domainModelVersion}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>UAG</dt>
              <dd className="text-stone-200">
                v{session.uagSessionVersion ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Artifacts</dt>
              <dd className="text-stone-200">{session.artifacts.length}</dd>
            </div>
          </dl>
        </StudioCard>
        <StudioCard>
          <h3 className="text-[13px] font-medium text-stone-200">Readiness</h3>
          <ul className="mt-3 space-y-2 text-[12px]">
            {session.readiness.dimensions.map((d) => (
              <li key={d.id} className="flex justify-between gap-3 text-stone-400">
                <span>{d.label}</span>
                <span className="text-stone-200">{d.score}</span>
              </li>
            ))}
          </ul>
        </StudioCard>
        <StudioCard className="lg:col-span-2">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full rounded-xl bg-black/40 p-3 text-[12px] text-stone-200 ring-1 ring-white/10"
            rows={3}
            placeholder="Review comment…"
          />
          <button
            type="button"
            disabled={busy || !comment.trim()}
            onClick={() =>
              run(async () => {
                await commentBackendPackage(session.id, comment);
                setComment("");
              })
            }
            className="mt-3 rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10 disabled:opacity-50"
          >
            Add comment
          </button>
        </StudioCard>
      </div>
    );
  }

  if (tab === "architecture") {
    return (
      <div className="grid gap-4">
        <StudioCard>
          <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap text-[12px] text-stone-300">
            {session.architecture.overview}
          </pre>
        </StudioCard>
        <StudioCard>
          <h3 className="text-[13px] font-medium text-stone-200">
            Layer diagram
          </h3>
          <pre className="mt-2 overflow-auto text-[11px] text-stone-500">
            {session.architecture.layerDiagramMermaid}
          </pre>
        </StudioCard>
      </div>
    );
  }

  if (tab === "modules") {
    return (
      <StudioCard>
        <ul className="space-y-3">
          {session.modules.map((m) => (
            <li
              key={m.id}
              className="border-b border-white/[0.04] pb-3 text-[12px]"
            >
              <p className="text-stone-200">
                {m.name}{" "}
                <span className="text-stone-500">
                  ({m.kind} · order {m.implementationOrder} · risk {m.risk})
                </span>
              </p>
              <p className="mt-1 text-stone-500">{m.purpose}</p>
              <p className="mt-1 text-stone-500">
                entities={m.ownedEntities.length} rules={m.businessRules.length}{" "}
                cmds={m.commands.length} queries={m.queries.length} events=
                {m.events.length}
              </p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "dependencies") {
    return (
      <StudioCard>
        <pre className="overflow-auto text-[11px] text-stone-500">
          {session.architecture.dependencyGraphMermaid}
        </pre>
        <ul className="mt-4 space-y-1 text-[12px] text-stone-400">
          {session.edges.map((e) => (
            <li key={e.id}>
              {e.fromModuleId} → {e.toModuleId} — {e.reason}
            </li>
          ))}
          {session.cycles.length ? (
            <li className="text-rose-400">
              Cycles: {session.cycles.map((c) => c.join(" → ")).join("; ")}
            </li>
          ) : (
            <li className="text-stone-500">No cycles detected.</li>
          )}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "business_rules") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-200">{m.name}</span>:{" "}
              {m.businessRules.join(", ") || "—"}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "commands") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-200">{m.name}</span>:{" "}
              {m.commands.join(", ") || "—"}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "queries") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-200">{m.name}</span>:{" "}
              {m.queries.join(", ") || "—"}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "events") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-200">{m.name}</span>:{" "}
              {m.events.join(", ") || "—"}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px]">
          {session.validation.map((v) => (
            <li
              key={v.id}
              className={
                v.severity === "error" ? "text-rose-400" : "text-amber-300"
              }
            >
              [{v.type}] {v.message}
            </li>
          ))}
          {session.validation.length === 0 ? (
            <li className="text-stone-500">No validation issues.</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "roadmap") {
    return (
      <StudioCard>
        <ol className="space-y-2 text-[12px] text-stone-400">
          {session.roadmap.map((r) => (
            <li key={r.moduleId}>
              {r.order}.{" "}
              <span className="text-stone-200">{r.moduleName}</span> —{" "}
              {r.storyHint}
            </li>
          ))}
        </ol>
      </StudioCard>
    );
  }

  if (tab === "history") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.history
            .slice()
            .reverse()
            .map((h) => (
              <li key={h.id}>
                <span className="text-stone-200">{h.action}</span> — {h.note}
              </li>
            ))}
          {session.comments.map((c) => (
            <li key={c.id}>
              <span className="text-stone-200">comment</span> — {c.body}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  const formats: ExportFormat[] = [
    "json",
    "markdown",
    "zip",
    "internal_package",
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <StudioCard>
        <div className="flex flex-wrap gap-2">
          {formats.map((format) => (
            <button
              key={format}
              type="button"
              disabled={busy}
              onClick={() =>
                run(() => exportBackendPackageSession(session.id, format))
              }
              className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10 disabled:opacity-50"
            >
              {format}
            </button>
          ))}
        </div>
      </StudioCard>
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.exports
            .slice()
            .reverse()
            .map((pkg) => (
              <li key={`${pkg.filename}-${pkg.createdAt}`}>
                {pkg.filename} · {pkg.artifactCount} · {pkg.checksum.slice(0, 8)}
              </li>
            ))}
          {session.exports.length === 0 ? (
            <li className="text-stone-500">No exports yet.</li>
          ) : null}
        </ul>
      </StudioCard>
    </div>
  );
}
