"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentUagSession,
  exportUagSession,
  getUagOverview,
  openUagSession,
  runUagInfrastructureSample,
} from "@/lib/universal-artifact-generator/actions";
import type {
  ExportFormat,
  UagOverview,
  UagSessionPayload,
} from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "artifacts", label: "Artifacts" },
  { id: "folders", label: "Folders" },
  { id: "templates", label: "Templates" },
  { id: "manifest", label: "Manifest" },
  { id: "metadata", label: "Metadata" },
  { id: "dependencies", label: "Dependencies" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const UniversalArtifactGeneratorView = memo(
  function UniversalArtifactGeneratorView({
    projectId,
  }: {
    projectId: string;
  }) {
    const [data, setData] = useState<UagOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<TabId>("overview");
    const [comment, setComment] = useState("");

    const refresh = useCallback(async () => {
      const overview = await getUagOverview(projectId);
      setData(overview);
      return overview;
    }, [projectId]);

    useEffect(() => {
      let cancelled = false;
      void getUagOverview(projectId)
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
          {error ?? "Universal Artifact Generator unavailable."}
        </div>
      );
    }

    const session = data.current;

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <PanelTitle
          eyebrow="Generation Kernel"
          title="Universal Artifact Generator"
          description="Generators describe WHAT. UAG decides HOW. No direct file writes."
        />

        {error ? (
          <p className="mt-4 text-[13px] text-rose-400">{error}</p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => openUagSession(projectId))}
            className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
          >
            Open Session
          </button>
          <button
            type="button"
            disabled={busy || !session}
            onClick={() =>
              session &&
              run(() => runUagInfrastructureSample(session.id))
            }
            className="rounded-full bg-white/[0.06] px-4 py-2 text-[12px] text-stone-200 ring-1 ring-white/10 disabled:opacity-50"
          >
            Run Infrastructure Sample
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Artifacts"
            value={String(session?.artifacts.length ?? 0)}
          />
          <MetricTile
            label="Folders"
            value={String(session?.folders.length ?? 0)}
          />
          <MetricTile
            label="Validation"
            value={String(session?.validation.length ?? 0)}
            hint="issues"
          />
          <MetricTile
            label="Status"
            value={session?.status ?? "none"}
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
              data={data}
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
  data,
  busy,
  comment,
  setComment,
  run,
}: {
  tab: TabId;
  session: UagSessionPayload | null;
  data: UagOverview;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          Open a UAG session to materialize infrastructure artifacts. Product
          Generator linkage:{" "}
          {data.productGenerationSessionId
            ? `v${data.productGenerationVersion} (${data.productGenerationStatus})`
            : "none yet"}
          .
        </p>
      </StudioCard>
    );
  }

  if (tab === "overview") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <h3 className="text-[13px] font-medium text-stone-200">Session</h3>
          <dl className="mt-3 space-y-2 text-[12px] text-stone-400">
            <div className="flex justify-between gap-4">
              <dt>Version</dt>
              <dd className="text-stone-200">{session.version}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Phase samples</dt>
              <dd className="text-stone-200">
                {session.artifacts[0]?.phase ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>PG session</dt>
              <dd className="truncate text-stone-200">
                {session.productGenerationSessionId ?? "—"}
              </dd>
            </div>
          </dl>
        </StudioCard>
        <StudioCard>
          <h3 className="text-[13px] font-medium text-stone-200">Comment</h3>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="mt-3 w-full rounded-xl bg-black/40 p-3 text-[12px] text-stone-200 ring-1 ring-white/10"
            rows={3}
            placeholder="Note for history…"
          />
          <button
            type="button"
            disabled={busy || !comment.trim()}
            onClick={() =>
              run(async () => {
                await commentUagSession(session.id, comment);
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

  if (tab === "artifacts") {
    return (
      <StudioCard>
        <ul className="space-y-2">
          {session.artifacts.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.04] py-2 text-[12px]"
            >
              <span className="text-stone-200">
                [{a.type}] {a.metadata.path}
              </span>
              <span className="text-stone-500">
                {a.status} · v{a.version} · {a.checksum.slice(0, 8)}
              </span>
            </li>
          ))}
          {session.artifacts.length === 0 ? (
            <li className="text-[12px] text-stone-500">No artifacts yet.</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "folders") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px]">
          {session.folders.map((f) => (
            <li key={f.path} className="flex justify-between gap-2 text-stone-300">
              <span>{f.path}/</span>
              <span className="text-stone-500">
                {f.mode} · {f.children.length} children
              </span>
            </li>
          ))}
          {session.folders.length === 0 ? (
            <li className="text-stone-500">No folders yet.</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "templates") {
    const templates = session.artifacts.filter(
      (a) =>
        a.type === "template" ||
        a.type === "documentation" ||
        a.type === "diagram" ||
        a.type === "configuration",
    );
    return (
      <StudioCard>
        <ul className="space-y-3">
          {templates.map((a) => (
            <li key={a.id}>
              <p className="text-[12px] text-stone-200">{a.metadata.path}</p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-black/50 p-2 text-[11px] text-stone-400">
                {(a.content ?? "").slice(0, 600)}
              </pre>
            </li>
          ))}
          {templates.length === 0 ? (
            <li className="text-[12px] text-stone-500">No template outputs.</li>
          ) : null}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "manifest") {
    return (
      <StudioCard>
        <pre className="max-h-[480px] overflow-auto text-[11px] text-stone-400">
          {session.manifest
            ? JSON.stringify(session.manifest, null, 2)
            : "No manifest yet."}
        </pre>
      </StudioCard>
    );
  }

  if (tab === "metadata") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px]">
          {session.artifacts.slice(0, 40).map((a) => (
            <li key={a.id} className="border-b border-white/[0.04] pb-2">
              <p className="text-stone-200">{a.name}</p>
              <p className="text-stone-500">
                generator={a.metadata.generatorId} · path={a.metadata.path} ·
                ext={a.metadata.extension ?? "—"} · {a.metadata.executionTimeMs}
                ms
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
        <p className="text-[12px] text-stone-400">
          {session.dependencyMap.edges.length} edges ·{" "}
          {session.dependencyMap.nodes.length} nodes
        </p>
        <ul className="mt-3 space-y-1 text-[11px] text-stone-500">
          {session.dependencyMap.edges.slice(0, 80).map((e) => (
            <li key={e.id}>
              {e.from} → {e.to}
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

  const formats: ExportFormat[] = ["json", "markdown", "zip", "internal_package"];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <StudioCard>
        <h3 className="text-[13px] font-medium text-stone-200">Export</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {formats.map((format) => (
            <button
              key={format}
              type="button"
              disabled={busy}
              onClick={() =>
                run(() => exportUagSession(session.id, format))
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
                {pkg.filename} · {pkg.artifactCount} artifacts ·{" "}
                {pkg.checksum.slice(0, 8)}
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
