"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentProjectAssembly,
  exportProjectAssemblySession,
  getProjectAssemblyOverview,
  runProjectAssembly,
} from "@/lib/project-assembly/actions";
import type {
  ProjectAssemblyOverview,
  ProjectAssemblyPayload,
} from "@/lib/project-assembly";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "architecture", label: "Architecture" },
  { id: "modules", label: "Modules" },
  { id: "dependencies", label: "Dependencies" },
  { id: "roadmap", label: "Roadmap" },
  { id: "folder", label: "Folder Structure" },
  { id: "validation", label: "Validation" },
  { id: "readiness", label: "Readiness" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ProjectAssemblyView = memo(function ProjectAssemblyView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ProjectAssemblyOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getProjectAssemblyOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getProjectAssemblyOverview(projectId)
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
        {error ?? "Project Specification unavailable."}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const spec = session?.specification;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Assembly"
        title="Project Specification"
        description="Assembles approved packages into one deterministic specification — what to build, never how to code."
      />

      {error ? (
        <p className="mt-4 text-[13px] text-rose-400">{error}</p>
      ) : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <p className="text-[13px] text-amber-200">
            Assembly blocked until every input package is approved:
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
          onClick={() => run(() => runProjectAssembly(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Assemble Project Specification
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Modules"
          value={String(spec?.modules.length ?? 0)}
        />
        <MetricTile
          label="Readiness"
          value={spec ? String(spec.readiness.overall) : "—"}
        />
        <MetricTile
          label="Validation"
          value={String(spec?.validation.length ?? 0)}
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
  session: ProjectAssemblyPayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No Project Specification yet. Assemble after all packages are ready.
        </p>
      </StudioCard>
    );
  }

  const spec = session.specification;

  if (tab === "overview") {
    return (
      <StudioCard>
        <p className="text-[14px] text-stone-100">{spec.overview.vision}</p>
        <p className="mt-3 text-[12px] text-stone-400">
          {spec.overview.businessScope}
        </p>
        <p className="mt-2 text-[12px] text-stone-400">
          {spec.overview.systemScope}
        </p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-[12px] text-stone-300">
          {spec.overview.objectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "architecture") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-300">{spec.architecture.summary}</p>
        <ul className="mt-4 space-y-3 text-[12px] text-stone-400">
          {spec.architecture.layers.map((l) => (
            <li key={l.id}>
              <span className="text-stone-100">{l.name}</span>
              <ul className="mt-1 list-disc pl-5">
                {l.responsibilities.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-black/40 p-3 text-[11px] text-stone-400">
          {spec.architecture.mermaid}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "modules") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {spec.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-100">{m.name}</span>{" "}
              <span className="text-stone-500">[{m.layer}]</span> — {m.purpose}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "dependencies") {
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-400">
          Backend → Database → API → Frontend → QA
        </p>
        <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto text-[11px] text-stone-400">
          {spec.dependencies.edges.slice(0, 80).map((e) => (
            <li key={e.id}>
              {e.from} → {e.to}
            </li>
          ))}
        </ul>
        {spec.dependencies.cycles.length ? (
          <p className="mt-3 text-[12px] text-rose-400">
            Cycles: {spec.dependencies.cycles.length}
          </p>
        ) : (
          <p className="mt-3 text-[12px] text-emerald-400/80">No cycles</p>
        )}
      </StudioCard>
    );
  }

  if (tab === "roadmap") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {spec.roadmap.map((r) => (
            <li key={r.phaseId}>
              Phase {r.order}: <span className="text-stone-100">{r.phaseName}</span>{" "}
              — {r.packages.join(", ") || "none"}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "folder") {
    return (
      <StudioCard>
        <ul className="space-y-1 font-mono text-[12px] text-stone-400">
          {spec.folderStructure.map((n) => (
            <li key={n.path}>{n.path}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {spec.validation.length === 0 ? (
            <li className="text-stone-500">No issues</li>
          ) : (
            spec.validation.map((v) => (
              <li key={v.id}>
                [{v.severity}/{v.type}] {v.message}
              </li>
            ))
          )}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "readiness") {
    return (
      <StudioCard>
        <p className="text-[14px] text-stone-100">
          Overall: {spec.readiness.overall}
        </p>
        <ul className="mt-3 space-y-2 text-[12px] text-stone-400">
          {spec.readiness.dimensions.map((d) => (
            <li key={d.id}>
              <span className="text-stone-200">
                {d.label}: {d.score}
              </span>{" "}
              — {d.explanation}
            </li>
          ))}
        </ul>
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
                await commentProjectAssembly(session.id, comment);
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

  return (
    <StudioCard>
      <div className="flex flex-wrap gap-2">
        {(["markdown", "json", "zip"] as ExportFormat[]).map((format) => (
          <button
            key={format}
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => exportProjectAssemblySession(session.id, format))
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
      <p className="mt-4 text-[11px] text-stone-500">
        Artifacts: {session.artifacts.map((a) => a.metadata.path).join(", ")}
      </p>
    </StudioCard>
  );
}
