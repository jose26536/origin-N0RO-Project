"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  commentProductionFactory,
  exportProductionFactorySession,
  getProductionFactoryOverview,
  runProductionFactory,
} from "@/lib/production-factory/actions";
import type {
  ProductionFactoryOverview,
  ProductionFactoryPayload,
} from "@/lib/production-factory";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "infrastructure", label: "Infrastructure" },
  { id: "deployment", label: "Deployment" },
  { id: "docker", label: "Docker" },
  { id: "kubernetes", label: "Kubernetes" },
  { id: "cicd", label: "CI/CD" },
  { id: "monitoring", label: "Monitoring" },
  { id: "security", label: "Security" },
  { id: "releases", label: "Releases" },
  { id: "validation", label: "Validation" },
  { id: "readiness", label: "Production Readiness" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ProductionFactoryView = memo(function ProductionFactoryView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ProductionFactoryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("readiness");
  const [comment, setComment] = useState("");

  const refresh = useCallback(async () => {
    setData(await getProductionFactoryOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getProductionFactoryOverview(projectId)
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
        {error ?? "Production Factory unavailable."}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const snap = session?.snapshot;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Deployment OS"
        title="Production Factory"
        description="Turn Implementation Factory output into Docker, CI/CD, infrastructure, monitoring, and one-click deployment plans."
      />

      {error ? (
        <p className="mt-4 text-[13px] text-rose-400">{error}</p>
      ) : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <p className="text-[13px] text-amber-200">
            Generation blocked until production prerequisites are ready:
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
          onClick={() => run(() => runProductionFactory(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Generate Production Package
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile
          label="Artifacts"
          value={String(snap?.stats.artifactCount ?? 0)}
        />
        <MetricTile
          label="Docker"
          value={String(snap?.stats.dockerFiles ?? 0)}
        />
        <MetricTile label="CI/CD" value={String(snap?.stats.cicdFiles ?? 0)} />
        <MetricTile
          label="Readiness"
          value={snap ? String(snap.readiness.score) : "—"}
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
  session: ProductionFactoryPayload | null;
  busy: boolean;
  comment: string;
  setComment: (v: string) => void;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No production package yet. Generate after Implementation Factory is
          ready.
        </p>
      </StudioCard>
    );
  }

  const s = session.snapshot;

  if (tab === "infrastructure") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-400">
          {s.infrastructure.map((c) => (
            <li key={c.id}>
              <span className="text-stone-200">{c.name}</span> — {c.purpose}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "deployment") {
    return (
      <StudioCard>
        <ul className="space-y-3 text-[12px] text-stone-400">
          {s.plans.map((p) => (
            <li key={p.id}>
              <span className="text-stone-100">{p.provider}</span>
              <ul className="mt-1 list-disc pl-5 text-[11px] text-stone-500">
                {p.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "docker") {
    return (
      <StudioCard>
        <ul className="space-y-1 font-mono text-[11px] text-stone-400">
          {s.artifacts
            .filter((a) => a.category === "docker")
            .map((a) => (
              <li key={a.id}>{a.path}</li>
            ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "kubernetes") {
    return (
      <StudioCard>
        <ul className="space-y-1 font-mono text-[11px] text-stone-400">
          {s.artifacts
            .filter((a) => a.category === "kubernetes" || a.category === "helm")
            .map((a) => (
              <li key={a.id}>{a.path}</li>
            ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "cicd") {
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-300">
          {s.cicdProviders.join(" · ")}
        </p>
        <ul className="mt-3 space-y-1 font-mono text-[11px] text-stone-400">
          {s.artifacts
            .filter((a) => a.category === "cicd")
            .map((a) => (
              <li key={a.id}>{a.path}</li>
            ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "monitoring") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {s.monitoring.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "security") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          {s.securityControls.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "releases") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">v{s.release.version}</p>
        <ul className="mt-2 space-y-1 text-[12px] text-stone-400">
          {s.release.releaseNotes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <ul className="space-y-1 text-[12px] text-stone-400">
          <li>build: {s.validation.build}</li>
          <li>tests: {s.validation.tests}</li>
          <li>security: {s.validation.security}</li>
          <li>coverage: {s.validation.coverage}</li>
          <li>secrets: {s.validation.secrets}</li>
          <li>docker: {s.validation.docker}</li>
          <li>cicd: {s.validation.cicd}</li>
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

  if (tab === "readiness") {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-200">{s.gate.reason}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {s.readiness.dimensions.map((d) => {
            const pct = Math.max(0, Math.min(100, d.score));
            return (
              <div key={d.id}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-stone-100">{d.label}</span>
                  <span className="text-stone-400">{pct}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#a855f7] to-[#6ea8ff]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-stone-500">{d.note}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[12px] text-stone-400">
          Overall score: {s.readiness.score}
          {s.readiness.pass ? " · Ready" : " · Not ready"}
        </p>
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
                await commentProductionFactory(session.id, comment);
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
              run(() => exportProductionFactorySession(session.id, format))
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
