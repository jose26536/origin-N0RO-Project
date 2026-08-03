"use client";

import { memo, useCallback, useEffect, useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import {
  exportGitHubPackageSession,
  getGitHubPackageOverview,
  runGitHubPackageGenerator,
} from "@/lib/github-package/actions";
import type { GitHubPackageOverview } from "@/lib/github-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";

export const GitHubPackageView = memo(function GitHubPackageView({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<GitHubPackageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setData(await getGitHubPackageOverview(projectId));
  }, [projectId]);

  useEffect(() => {
    void getGitHubPackageOverview(projectId)
      .then((o) => {
        setData(o);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed");
        setLoading(false);
      });
  }, [projectId]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-500" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="px-6 text-stone-400">{error ?? "Unavailable"}</div>
    );
  }

  const session = data.current;
  const blocked = data.blockingIssues.length > 0;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
      <PanelTitle
        eyebrow="Collaboration"
        title="GitHub Package"
        description="Branch strategy, PR/issue templates, milestones, CI, CODEOWNERS — synchronized with Project Specification."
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
      <button
        type="button"
        disabled={busy || blocked}
        onClick={() => run(() => runGitHubPackageGenerator(projectId))}
        className="mt-6 rounded-full bg-stone-100 px-4 py-2 text-[12px] font-medium text-stone-950 disabled:opacity-50"
      >
        Generate GitHub Package
      </button>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <MetricTile
          label="Milestones"
          value={String(session?.milestones.length ?? 0)}
        />
        <MetricTile
          label="Labels"
          value={String(session?.labels.length ?? 0)}
        />
        <MetricTile
          label="Artifacts"
          value={String(session?.artifacts.length ?? 0)}
        />
      </div>
      <StudioCard className="mt-6">
        <ul className="space-y-2 text-[12px] text-stone-300">
          {(session?.milestones ?? []).map((m) => (
            <li key={m.id}>
              <span className="text-stone-100">{m.title}</span> — {m.description}
            </li>
          ))}
        </ul>
      </StudioCard>
      {session ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {(["markdown", "json", "zip"] as ExportFormat[]).map((format) => (
            <button
              key={format}
              type="button"
              disabled={busy}
              onClick={() =>
                run(() => exportGitHubPackageSession(session.id, format))
              }
              className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-stone-200 ring-1 ring-white/10"
            >
              Export {format}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
});
