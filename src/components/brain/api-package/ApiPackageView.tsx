"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentApiPackage,
  exportApiPackageSession,
  getApiPackageOverview,
  runApiPackageGenerator,
} from "@/lib/api-package/actions";
import type {
  ApiPackageOverview,
  ApiPackagePayload,
} from "@/lib/api-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "resources", label: "Resources" },
  { id: "operations", label: "Operations" },
  { id: "contracts", label: "Contracts" },
  { id: "security", label: "Security" },
  { id: "versioning", label: "Versioning" },
  { id: "events", label: "Events" },
  { id: "validation", label: "Validation" },
  { id: "roadmap", label: "Roadmap" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ApiPackageView = memo(function ApiPackageView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ApiPackageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    const overview = await getApiPackageOverview(projectId);
    setData(overview);
    return overview;
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getApiPackageOverview(projectId)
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
        {error ?? "API Package unavailable."}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Product Generator"
        title="API Package"
        description="API architecture only — resources from Domain Model, artifacts via UAG. No endpoints or OpenAPI."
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
          onClick={() => run(() => runApiPackageGenerator(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Generate API Package
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Resources"
          value={String(session?.resources.length ?? 0)}
        />
        <MetricTile
          label="Operations"
          value={String(session?.operations.length ?? 0)}
        />
        <MetricTile
          label="Readiness"
          value={session ? String(session.readiness.overall) : "—"}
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
  session: ApiPackagePayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          Generate an API Package once Backend and Database packages are ready.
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
              <dt>Pagination</dt>
              <dd className="text-stone-200">
                {session.architecture.pagination.primary}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Contracts</dt>
              <dd className="text-stone-200">{session.contracts.length}</dd>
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
              <li
                key={d.id}
                className="flex justify-between gap-3 text-stone-400"
              >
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
                await commentApiPackage(session.id, comment);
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

  if (tab === "resources") {
    return (
      <StudioCard>
        <ul className="space-y-3">
          {session.resources.map((r) => (
            <li
              key={r.id}
              className="border-b border-white/[0.04] pb-3 text-[12px]"
            >
              <p className="text-stone-200">
                {r.name}{" "}
                <span className="text-stone-500">({r.ownerContextName})</span>
              </p>
              <p className="mt-1 text-stone-500">{r.purpose}</p>
              <p className="mt-1 text-stone-500">
                ops={r.operations.join(", ")}
              </p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "operations") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.operations.map((o) => (
            <li key={o.id}>
              <span className="text-stone-200">{o.name}</span> ({o.kind})
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "contracts") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.contracts.map((c) => (
            <li key={c.id}>
              <span className="text-stone-200">{c.name}</span> — {c.kind}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "security") {
    const s = session.architecture.security;
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-300">{s.authenticationFlow}</p>
        <p className="mt-2 text-[12px] text-stone-400">{s.authorizationSurface}</p>
        <p className="mt-3 text-[12px] text-stone-500">
          Scopes: {s.scopes.join(", ")}
        </p>
        <p className="mt-1 text-[12px] text-stone-500">
          Rate limiting: {s.rateLimitingStrategy}
        </p>
      </StudioCard>
    );
  }

  if (tab === "versioning") {
    const v = session.architecture.versioning;
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-200">{v.policy}</p>
        <ul className="mt-3 space-y-1 text-[12px] text-stone-400">
          {v.compatibilityRules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-stone-500">{v.deprecationStrategy}</p>
      </StudioCard>
    );
  }

  if (tab === "events") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {session.events.map((e) => (
            <li key={e.id}>
              <span className="text-stone-200">{e.name}</span> ({e.role})
            </li>
          ))}
          {session.events.length === 0 ? (
            <li className="text-stone-500">No event interfaces.</li>
          ) : null}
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
            <li key={`${r.order}-${r.title}`}>
              {r.order}.{" "}
              <span className="text-stone-200">{r.title}</span> — {r.focus}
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
                run(() => exportApiPackageSession(session.id, format))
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
