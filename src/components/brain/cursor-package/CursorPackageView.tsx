"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentCursorPackage,
  exportCursorPackageSession,
  getCursorPackageOverview,
  runCursorPackageGenerator,
} from "@/lib/cursor-package/actions";
import type {
  CursorPackageOverview,
  CursorPackagePayload,
} from "@/lib/cursor-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "workspace", label: "Workspace" },
  { id: "master", label: "Master Prompt" },
  { id: "sprints", label: "Sprints" },
  { id: "context", label: "Context" },
  { id: "memory", label: "Memory" },
  { id: "rules", label: "Rules" },
  { id: "dependencies", label: "Dependencies" },
  { id: "tasks", label: "Tasks" },
  { id: "validation", label: "Validation" },
  { id: "checkpoints", label: "Checkpoints" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const CursorPackageView = memo(function CursorPackageView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<CursorPackageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getCursorPackageOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getCursorPackageOverview(projectId)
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
        {error ?? "Cursor Package unavailable."}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="AI Workspace"
        title="Cursor Package"
        description="Complete engineering workspace from Project Specification — one master prompt, incremental sprints, AI memory, resume, validation pack."
      />

      {error ? (
        <p className="mt-4 text-[13px] text-rose-400">{error}</p>
      ) : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <p className="text-[13px] text-amber-200">
            Generation blocked until Project Specification is ready:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
            {data.blockingIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      {!blocked && data.softWarnings.length > 0 ? (
        <StudioCard className="mt-4">
          <p className="text-[12px] text-stone-400">
            Soft inputs missing (workspace still generates):
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] text-stone-500">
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
          onClick={() => run(() => runCursorPackageGenerator(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Generate Cursor Package
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Sprints"
          value={String(session?.sprints.length ?? 0)}
        />
        <MetricTile
          label="Milestones"
          value={String(session?.milestones.length ?? 0)}
        />
        <MetricTile
          label="Readiness"
          value={session ? String(session.readiness.overall) : "—"}
        />
        <MetricTile
          label="Incremental"
          value={
            session
              ? session.incremental.fullRebuild
                ? "full"
                : String(session.incremental.regeneratedSprintIds.length)
              : "—"
          }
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

function artifact(
  session: CursorPackagePayload,
  path: string,
): string | null {
  return (
    session.artifacts.find((a) => a.metadata.path === path)?.content ?? null
  );
}

function TabBody({
  tab,
  session,
  busy,
  comment,
  setComment,
  run,
}: {
  tab: TabId;
  session: CursorPackagePayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No Cursor workspace yet. Generate after Project Specification is
          approved.
        </p>
      </StudioCard>
    );
  }

  if (tab === "overview") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-300">
          Spec v{session.projectSpecificationVersion} → {session.sprints.length}{" "}
          sprints / {session.epics.length} epics
        </p>
        <p className="mt-2 text-[12px] text-stone-500">
          {session.incremental.reason}
        </p>
        <p className="mt-1 text-[12px] text-stone-500">
          {session.readiness.explanation}
        </p>
        <ul className="mt-4 space-y-1 text-[12px] text-stone-400">
          {session.validation.slice(0, 12).map((v) => (
            <li key={v.id}>
              [{v.severity}/{v.type}] {v.message}
            </li>
          ))}
          {session.validation.length === 0 ? (
            <li className="text-stone-500">No validation issues</li>
          ) : null}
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
                await commentCursorPackage(session.id, comment);
                setComment("");
              })
            }
            className="rounded-full bg-stone-100 px-3 py-1.5 text-[11px] text-stone-950 disabled:opacity-50"
          >
            Comment
          </button>
        </div>
        <ul className="mt-3 space-y-1 text-[11px] text-stone-500">
          {session.history.slice(-6).map((h) => (
            <li key={h.id}>
              {h.action}: {h.note}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "workspace") {
    return (
      <StudioCard>
        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap text-[11px] text-stone-400">
          {JSON.stringify(session.manifests.workspace, null, 2)}
        </pre>
        <p className="mt-3 text-[11px] text-stone-500">
          Manifests: workspace · modules · dependencies · tasks · validation ·
          memory · TASK_INDEX · CHECKPOINTS
        </p>
      </StudioCard>
    );
  }

  if (tab === "master") {
    return (
      <StudioCard>
        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap text-[11px] text-stone-400">
          {artifact(session, "cursor-package/MASTER_PROMPT.md") ??
            "MASTER_PROMPT.md not found"}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "sprints") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px] text-stone-300">
          {session.sprints.map((s) => (
            <li key={s.id}>
              <span className="text-stone-100">
                {s.id}: {s.name}
              </span>
              <span className="text-stone-500">
                {" "}
                — {s.objective.slice(0, 80)}
                {s.objective.length > 80 ? "…" : ""}
              </span>
              <div className="mt-1 text-[11px] text-stone-500">
                modules: {s.affectedModules.join(", ") || "none"} · files:{" "}
                {s.files.length} · next {s.nextSprintId ?? "end"}
              </div>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "context") {
    return (
      <StudioCard>
        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap text-[11px] text-stone-400">
          {artifact(session, "cursor-package/CURSOR_CONTEXT.md") ??
            "CURSOR_CONTEXT.md not found"}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "memory") {
    return (
      <StudioCard>
        <p className="text-[12px] font-medium text-stone-200">AI Memory</p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-400">
          {session.aiMemory.previousMistakes.slice(0, 6).map((x) => (
            <li key={x}>mistake: {x}</li>
          ))}
          {session.aiMemory.knowledgeGraphHints.slice(0, 4).map((x) => (
            <li key={x}>kg: {x}</li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] font-medium text-stone-200">
          Cursor rule files
        </p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-500">
          {session.memoryFiles.map((f) => (
            <li key={f.path}>{f.path}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "rules") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {session.cursorRules.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
          {session.cursorRules.neverTouch.map((r) => (
            <li key={r}>{r}</li>
          ))}
          {session.cursorRules.neverModify.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "dependencies") {
    return (
      <StudioCard>
        <pre className="mb-4 max-h-48 overflow-auto whitespace-pre-wrap text-[11px] text-stone-500">
          {session.taskGraphMermaid}
        </pre>
        <ul className="max-h-64 space-y-1 overflow-y-auto text-[11px] text-stone-400">
          {session.dependencies.map((e) => (
            <li key={e.id}>
              {e.from} → {e.to}: {e.reason}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "tasks") {
    const index = session.manifests.taskIndex;
    return (
      <StudioCard>
        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap text-[11px] text-stone-400">
          {JSON.stringify(index, null, 2)}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <p className="text-[12px] font-medium text-stone-200">
          Definition of Done
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-stone-400">
          {session.verification.definitionOfDone.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] font-medium text-stone-200">
          Per-sprint verification
        </p>
        <ul className="mt-2 space-y-1 text-[11px] text-stone-500">
          {session.sprints.slice(0, 8).map((s) => (
            <li key={s.id}>
              {s.id}: {s.verification.lint} · {s.verification.test} ·{" "}
              {s.verification.build}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "checkpoints") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">
          Resume: {session.recovery.currentSprintId ?? "—"}
        </p>
        <p className="mt-1 text-[11px] text-stone-500">
          lastFile: {session.recovery.lastFile ?? "—"}
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-stone-500">
          {session.recovery.resumeInstructions.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap text-[10px] text-stone-500">
          {JSON.stringify(session.manifests.checkpoints, null, 2)}
        </pre>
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
              run(() => exportCursorPackageSession(session.id, format))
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
