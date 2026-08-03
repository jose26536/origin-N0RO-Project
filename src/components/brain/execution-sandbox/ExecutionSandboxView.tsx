"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportSandboxSession,
  getSandboxOverview,
  refreshSandbox,
} from "@/lib/execution-sandbox/actions";
import type {
  SandboxOverview,
  SandboxPayload,
  SuiteResult,
} from "@/lib/execution-sandbox";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "build", label: "Build" },
  { id: "architecture", label: "Architecture" },
  { id: "coverage", label: "Coverage" },
  { id: "packages", label: "Packages" },
  { id: "security", label: "Security" },
  { id: "performance", label: "Performance" },
  { id: "diff", label: "AI Diff" },
  { id: "scores", label: "Worker Scores" },
  { id: "replay", label: "Replay" },
  { id: "validation", label: "Validation" },
  { id: "reports", label: "Reports" },
  { id: "export", label: "Export" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const ExecutionSandboxView = memo(function ExecutionSandboxView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<SandboxOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const refresh = useCallback(async () => {
    setData(await getSandboxOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getSandboxOverview(projectId)
      .then((o) => {
        if (!cancelled) {
          setData(o);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed");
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
      setError(err instanceof Error ? err.message : "Action failed");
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
      <div className="flex min-h-[50vh] items-center justify-center text-stone-400">
        {error ?? "Execution Sandbox unavailable"}
      </div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;
  const gate = session?.snapshot.gate;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Artifact Verification"
        title="Execution Sandbox"
        description="Every sprint runs in an isolated sandbox. Architecture, coverage, security, performance, and AI diff must PASS before GitHub unlocks."
      />

      {error ? <p className="mt-4 text-[13px] text-rose-400">{error}</p> : null}

      {blocked ? (
        <StudioCard className="mt-4">
          <ul className="list-disc pl-5 text-[12px] text-amber-200">
            {data.blockingIssues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      <div className="mt-6">
        <button
          type="button"
          disabled={busy || blocked}
          onClick={() => run(() => refreshSandbox(projectId))}
          className="rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
        >
          Run Sandbox Verification
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Gate" value={gate?.overall ?? "—"} />
        <MetricTile
          label="GitHub"
          value={gate?.githubUnlocked ? "Unlocked" : "Locked"}
        />
        <MetricTile
          label="Trust v"
          value={String(data.trustStats.version)}
        />
        <MetricTile
          label="Avg trust"
          value={String(data.trustStats.avgTrust || "—")}
        />
        <MetricTile
          label="Sprint"
          value={session?.snapshot.sprintName ?? "—"}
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
          exit={{ opacity: 0 }}
          className="mt-6"
        >
          <TabBody tab={tab} session={session} busy={busy} run={run} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
});

function TabBody({
  tab,
  session,
  busy,
  run,
}: {
  tab: TabId;
  session: SandboxPayload | null;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  if (!session) {
    return (
      <StudioCard>
        <p className="text-[13px] text-stone-400">
          No sandbox run yet. Verify after Project Specification exists.
        </p>
      </StudioCard>
    );
  }
  const s = session.snapshot;

  if (tab === "overview") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Gate
          </p>
          <p className="mt-2 text-[14px] text-stone-100">{s.gate.reason}</p>
          <ul className="mt-3 space-y-1 text-[12px] text-stone-400">
            {Object.values(s.suites).map((suite) => (
              <li key={suite.id}>
                <span
                  className={
                    suite.result === "PASS"
                      ? "text-emerald-300"
                      : suite.result === "FAIL"
                        ? "text-rose-300"
                        : "text-amber-200"
                  }
                >
                  [{suite.result}]
                </span>{" "}
                {suite.name}
              </li>
            ))}
          </ul>
        </StudioCard>
        <StudioCard>
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Timeline
          </p>
          <ul className="mt-3 space-y-2 text-[12px]">
            {s.timeline.map((t) => (
              <li key={t.id} className="flex gap-3">
                <span className="w-12 font-mono text-amber-200/90">
                  {t.clockLabel}
                </span>
                <span className="text-stone-300">
                  {t.stage} [{t.result}]
                </span>
              </li>
            ))}
          </ul>
        </StudioCard>
      </div>
    );
  }

  const suiteTab: Partial<Record<TabId, SuiteResult>> = {
    build: s.suites.build,
    architecture: s.suites.architecture,
    coverage: s.suites.coverage,
    packages: s.suites.packages,
    security: s.suites.security,
    performance: s.suites.performance,
    diff: s.suites.aiDiff,
  };
  if (suiteTab[tab]) {
    return <SuitePanel suite={suiteTab[tab]!} />;
  }

  if (tab === "scores") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.workerScores.map((w) => (
          <StudioCard key={w.workerId}>
            <p className="text-[14px] text-stone-100">{w.name}</p>
            <p className="mt-1 text-[20px] text-amber-200">{w.trustScore}</p>
            <p className="text-[11px] text-stone-500">Overall Trust Score</p>
            <ul className="mt-3 space-y-1 text-[11px] text-stone-400">
              <li>Success {w.successRate}%</li>
              <li>Recovery {w.recoveryRate}%</li>
              <li>Avg time {w.averageTimeMinutes}m</li>
              <li>Bug density {w.bugDensity}</li>
              <li>Rework {w.reworkCount}</li>
              <li>Arch accuracy {w.architectureAccuracy}%</li>
              <li>Review accuracy {w.reviewAccuracy}%</li>
            </ul>
          </StudioCard>
        ))}
        <StudioCard className="sm:col-span-2">
          <p className="text-[12px] uppercase tracking-wide text-stone-500">
            Supervisor routing
          </p>
          <ul className="mt-3 space-y-2 text-[12px] text-stone-300">
            {s.supervisorRouting.map((r) => (
              <li key={r.id}>
                {r.decision} → <span className="text-amber-200">{r.workerId}</span>{" "}
                (trust {r.basedOnTrust})
              </li>
            ))}
          </ul>
        </StudioCard>
      </div>
    );
  }

  if (tab === "replay") {
    return (
      <StudioCard>
        <p className="text-[12px] text-stone-500">
          Sprint {s.replay.sprintId ?? "—"} · reconstructable=
          {String(s.replay.reconstructable)}
        </p>
        <ul className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto text-[12px]">
          {s.replay.frames.map((f) => (
            <li key={f.id} className="flex gap-3">
              <span className="w-16 shrink-0 font-mono text-amber-200/80">
                {f.clockLabel}
              </span>
              <div>
                <p className="text-stone-100">
                  {f.actor} · {f.action}
                </p>
                <p className="text-stone-500">{f.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "validation") {
    return (
      <StudioCard>
        <p className="text-[14px] text-stone-100">
          {s.gate.overall} — GitHub{" "}
          {s.gate.githubUnlocked ? "unlocked" : "locked"}
        </p>
        <ul className="mt-3 list-disc pl-5 text-[12px] text-rose-300/90">
          {s.gate.blockingFailures.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] uppercase tracking-wide text-stone-500">
          Feedback loop
        </p>
        <ul className="mt-2 space-y-2 text-[12px] text-stone-300">
          {s.feedback.map((f) => (
            <li key={f.id}>
              → {f.to}: {f.issue}
              <p className="text-emerald-300/80">Fix: {f.requiredFix}</p>
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  if (tab === "reports") {
    return (
      <StudioCard>
        <ul className="space-y-2 text-[12px] text-stone-300">
          {s.evolution.map((e) => (
            <li key={e.id}>
              <span className="text-stone-100">{e.title}</span>
              <p className="text-stone-500">{e.detail}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] uppercase tracking-wide text-stone-500">
          Audit
        </p>
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-[11px] text-stone-500">
          {s.auditTrail.slice(0, 40).map((a) => (
            <li key={a.id}>
              [{a.result}] {a.detail}
            </li>
          ))}
        </ul>
      </StudioCard>
    );
  }

  return (
    <StudioCard>
      <ul className="font-mono text-[11px] text-stone-500">
        {session.artifacts.map((a) => (
          <li key={a.id}>{a.metadata.path}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {(["markdown", "json", "zip"] as ExportFormat[]).map((format) => (
          <button
            key={format}
            type="button"
            disabled={busy}
            onClick={() => run(() => exportSandboxSession(session.id, format))}
            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10"
          >
            Export {format}
          </button>
        ))}
      </div>
    </StudioCard>
  );
}

function SuitePanel({ suite }: { suite: SuiteResult }) {
  return (
    <StudioCard>
      <p className="text-[14px] text-stone-100">
        {suite.name}{" "}
        <span className="text-stone-500">[{suite.result}]</span>
      </p>
      <p className="mt-1 text-[12px] text-stone-400">{suite.summary}</p>
      <ul className="mt-4 space-y-3 text-[12px]">
        {suite.checks.map((c) => (
          <li key={c.id}>
            <span
              className={
                c.result === "PASS"
                  ? "text-emerald-300"
                  : c.result === "FAIL"
                    ? "text-rose-300"
                    : "text-amber-200"
              }
            >
              [{c.result}]
            </span>{" "}
            <span className="text-stone-200">{c.name}</span>
            <p className="text-stone-500">{c.detail}</p>
            <p className="text-[10px] text-stone-600">{c.auditableRef}</p>
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}
