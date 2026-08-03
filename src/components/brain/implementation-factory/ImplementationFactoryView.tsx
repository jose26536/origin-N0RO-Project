"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentImplementationFactory,
  exportImplementationFactorySession,
  getImplementationFactoryOverview,
  runImplementationFactory,
} from "@/lib/implementation-factory/actions";
import type {
  ImplementationFactoryOverview,
  ImplementationFactoryPayload,
} from "@/lib/implementation-factory";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "modules", label: "Modules" },
  { id: "layers", label: "Layers" },
  { id: "code", label: "Code" },
  { id: "tests", label: "Tests" },
  { id: "validation", label: "Validation" },
  { id: "build", label: "Build" },
  { id: "coverage", label: "Coverage" },
  { id: "docs", label: "Docs" },
  { id: "regeneration", label: "Regeneration" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ImplementationFactoryView = memo(
  function ImplementationFactoryView({ projectId }: { projectId: string }) {
    const [data, setData] = useState<ImplementationFactoryOverview | null>(
      null,
    );
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<TabId>("modules");
    const [comment, setComment] = useState("");

    const refresh = useCallback(async () => {
      setData(await getImplementationFactoryOverview(projectId));
    }, [projectId]);

    useEffect(() => {
      let cancelled = false;
      void getImplementationFactoryOverview(projectId)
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
      return (
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
        </div>
      );
    }

    if (!data) {
      return (
        <div className="flex min-h-[50vh] items-center justify-center px-6 text-stone-400">
          {error ?? "Implementation Factory unavailable."}
        </div>
      );
    }

    const session = data.current;
    const blocked = data.blockingIssues.length > 0;
    const snap = session?.snapshot;

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <PanelTitle
          eyebrow="Code Generation"
          title="Implementation Factory"
          description="Generate real application source from approved packages — modules, layers, APIs, database, frontend, tests, docs."
        />

        {error ? (
          <p className="mt-4 text-[13px] text-rose-400">{error}</p>
        ) : null}

        {blocked ? (
          <StudioCard className="mt-4">
            <p className="text-[13px] text-amber-200">
              Generation blocked until approved packages are ready:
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
            <p className="text-[12px] text-stone-400">Soft inputs missing:</p>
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
            onClick={() => run(() => runImplementationFactory(projectId))}
            className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
          >
            Generate Implementation
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <MetricTile
            label="Modules"
            value={String(snap?.stats.moduleCount ?? 0)}
          />
          <MetricTile label="Files" value={String(snap?.stats.fileCount ?? 0)} />
          <MetricTile label="Tests" value={String(snap?.stats.testCount ?? 0)} />
          <MetricTile
            label="Coverage"
            value={snap ? `${snap.coverage.lines}%` : "—"}
          />
          <MetricTile
            label="Gate"
            value={snap?.gate.accepted ? "PASS" : session?.status ?? "none"}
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
  },
);

function TabBody({
  tab,
  session,
  busy,
  comment,
  setComment,
  run,
}: {
  tab: TabId;
  session: ImplementationFactoryPayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No implementation yet. Generate after packages are approved.
        </p>
      </StudioCard>
    );
  }

  const s = session.snapshot;

  if (tab === "modules") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {s.modules.map((m) => (
            <li key={m.id}>
              <span className="text-stone-100">{m.name}</span>
              <span className="text-stone-500">
                {" "}
                — {m.fileIds.length} files
                {m.regenerated ? " · regenerated" : " · skipped"}
              </span>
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
                await commentImplementationFactory(session.id, comment);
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

  if (tab === "layers") {
    const layers = [
      "application",
      "domain",
      "infrastructure",
      "presentation",
      "shared",
    ];
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {layers.map((layer) => (
            <li key={layer}>
              {layer}:{" "}
              {s.files.filter((f) => f.layer === layer).length} files
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "code") {
    return (
      <StudioCard>
        <ul className="max-h-96 space-y-1 overflow-y-auto font-mono text-[11px] text-stone-400">
          {s.files
            .filter((f) => f.layer !== "docs" && f.layer !== "test")
            .slice(0, 80)
            .map((f) => (
              <li key={f.id}>
                [{f.language}] {f.path}
              </li>
            ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "tests") {
    return (
      <StudioCard>
        <ul className="max-h-96 space-y-1 overflow-y-auto text-[11px] text-stone-400">
          {s.files
            .filter((f) => f.layer === "test")
            .map((f) => (
              <li key={f.id}>
                [{f.kind}] {f.path}
              </li>
            ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>lint: {s.validation.lint}</li>
          <li>build: {s.validation.build}</li>
          <li>tests: {s.validation.tests}</li>
          <li>security: {s.validation.security}</li>
          <li>architecture: {s.validation.architecture}</li>
          <li>typescript: {s.validation.typescript}</li>
        </ul>
        <ul className="mt-3 space-y-1 text-[11px] text-stone-500">
          {s.validation.issues.map((i) => (
            <li key={i.id}>
              [{i.severity}] {i.message}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "build") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-300">{s.gate.reason}</p>
        <ul className="mt-3 space-y-1 text-[12px] text-stone-500">
          <li>npm install</li>
          <li>npm run lint → {s.validation.lint}</li>
          <li>npm run build → {s.validation.build}</li>
          <li>npm test → {s.validation.tests}</li>
        </ul>
      </StudioCard>
    );
  }

  if (tab === "coverage") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>statements: {s.coverage.statements}%</li>
          <li>branches: {s.coverage.branches}%</li>
          <li>functions: {s.coverage.functions}%</li>
          <li>lines: {s.coverage.lines}%</li>
          <li className="font-mono text-[11px]">{s.coverage.reportPath}</li>
        </ul>
      </StudioCard>
    );
  }

  if (tab === "docs") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {s.docs.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "regeneration") {
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-300">{s.regeneration.reason}</p>
        <p className="mt-3 text-[11px] font-medium text-stone-200">
          Regenerated
        </p>
        <ul className="mt-1 space-y-1 text-[11px] text-stone-500">
          {s.regeneration.regeneratedModuleIds.map((id) => (
            <li key={id}>{id}</li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] font-medium text-stone-200">Skipped</p>
        <ul className="mt-1 space-y-1 text-[11px] text-stone-500">
          {s.regeneration.skippedModuleIds.map((id) => (
            <li key={id}>{id}</li>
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
              run(() => exportImplementationFactorySession(session.id, format))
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
