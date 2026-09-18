"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicCorpusMetrics } from "@/lib/noro-data/public-metrics";
import {
  AskNoroInput,
  DataMetric,
  DataPanel,
  DistributionBars,
  EmptyState,
  SignalRow,
  SourceBadge,
  StatusIndicator,
} from "./ds";
import { NORO_PRODUCTS } from "@/lib/noro-data/products";

type OverviewPayload = {
  metrics: PublicCorpusMetrics;
  changes: Array<{ id: string; entityId: string; name: string; kind: string; metric: string; observedAt: string }>;
  signals: Array<{
    id: string;
    entityId: string;
    name: string;
    method: string;
    freshnessScore: number;
    confidenceScore: number;
    sourceCoverage: number;
    observationCount: number;
  }>;
};

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

function pct(n: number) {
  return `${Math.round(n * 1000) / 10}%`;
}

export function DataLanding() {
  const router = useRouter();
  const [ask, setAsk] = useState("");
  const [metrics, setMetrics] = useState<PublicCorpusMetrics | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);

  useEffect(() => {
    void fetch("/api/noro-data/public-metrics")
      .then((res) => res.json())
      .then((json: { ok?: boolean; metrics?: PublicCorpusMetrics }) => {
        if (json.ok && json.metrics) setMetrics(json.metrics);
      })
      .catch(() => undefined);
    void fetch("/api/noro-data/console", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "corpus_overview" }),
    })
      .then((res) => res.json())
      .then((json: { ok?: boolean; result?: OverviewPayload; account?: { creditBalance: number } }) => {
        if (json.ok && json.result) setOverview(json.result);
      })
      .catch(() => undefined);
  }, []);

  const live = overview?.metrics ?? metrics;

  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--noro-accent)]">
            NORO Data
          </p>
          <h1 className="mt-2 text-[2.1rem] font-black tracking-tight text-white sm:text-[2.6rem]">
            The world&apos;s companies, connected.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] text-[#9b98a8]">
            Command center over the owned NORO graph. Empty panels stay empty. Nothing is invented.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusIndicator live={Boolean(live && live.canonicalCompanies > 0)} label={live?.canonicalCompanies ? "Corpus loaded" : "Corpus empty in this environment"} />
        </div>
      </div>

      <div className="mt-6">
        <AskNoroInput
          value={ask}
          onChange={setAsk}
          onSubmit={() => {
            const q = ask.trim();
            router.push(q ? `/data/leads?tab=ask&q=${encodeURIComponent(q)}` : "/data/leads?tab=ask");
          }}
        />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DataMetric label="Companies" value={live ? fmt(live.canonicalCompanies) : "—"} />
        <DataMetric label="Historical snapshots" value={live ? fmt(live.historicalSnapshots) : "—"} />
        <DataMetric label="Change events" value={live ? fmt(live.changeEvents) : "—"} />
        <DataMetric label="Signals" value={live ? fmt(live.signals) : "—"} />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <DataPanel title="Coverage" kicker="Stored fields">
          {live ? (
            <ul className="space-y-2 text-[13px] text-[#c4c2d0]">
              <li>Domains {fmt(live.domains)} · coverage {pct(live.domainCoverage)}</li>
              <li>Public {fmt(live.publicCompanies)} · private {fmt(live.privateCompanies)}</li>
              <li>Research {fmt(live.researchInstitutions)}</li>
              <li>Multi-source {fmt(live.multiSourceCompanies)}</li>
              <li>Avg confidence {live.averageConfidence.toFixed(2)} · freshness {pct(live.freshness)}</li>
            </ul>
          ) : (
            <p className="text-[13px] text-[#9b98a8]">Waiting for corpus metrics.</p>
          )}
        </DataPanel>
        <DataPanel title="Industries" kicker="From stored classification">
          <DistributionBars rows={live?.industries ?? []} />
        </DataPanel>
        <DataPanel title="Countries" kicker="From stored country">
          <DistributionBars rows={live?.countries ?? []} />
        </DataPanel>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <DataPanel
          title="Recent changes"
          kicker="Append-only"
          action={
            <Link href="/data/intelligence?tab=history" className="text-[12px] text-[#a855f7]">
              History
            </Link>
          }
        >
          {(overview?.changes ?? []).length ? (
            <div>
              {overview!.changes.slice(0, 8).map((change) => (
                <SignalRow
                  key={change.id}
                  name={change.name}
                  kind={`${change.kind} · ${change.metric}`}
                  observedAt={change.observedAt}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recent change events in this session view."
              body="Sign in to load the authenticated change feed, or open Intelligence history."
              actions={[{ href: "/data/intelligence?tab=history", label: "Open history", primary: true }]}
            />
          )}
        </DataPanel>
        <DataPanel
          title="Signals"
          kicker="Derived"
          action={
            <Link href="/data/intelligence?tab=signals" className="text-[12px] text-[#a855f7]">
              Signals
            </Link>
          }
        >
          {(overview?.signals ?? []).length ? (
            <div>
              {overview!.signals.slice(0, 8).map((signal) => (
                <SignalRow
                  key={signal.id}
                  name={signal.name}
                  kind={signal.method}
                  observedAt={undefined}
                  detail={`confidence ${signal.confidenceScore.toFixed(2)} · sources ${signal.sourceCoverage}`}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No derived signals loaded."
              body="Signals are computed from stored snapshots. Open Intelligence to query them."
              actions={[{ href: "/data/intelligence?tab=signals", label: "Open signals", primary: true }]}
            />
          )}
        </DataPanel>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <DataPanel title="Sources" kicker="Policy status">
          {live?.sources?.length ? (
            <ul className="space-y-3">
              {live.sources.map((source) => (
                <li key={source.sourceId} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-medium text-white">{source.sourceName}</p>
                    <p className="text-[12px] text-[#9b98a8]">
                      {source.dataClass} · {source.records.toLocaleString()} records
                    </p>
                  </div>
                  <SourceBadge status={source.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#9b98a8]">Source registry loads with corpus metrics.</p>
          )}
        </DataPanel>
        <DataPanel title="Products" kicker="Same canonical IDs">
          <div className="grid gap-2">
            {NORO_PRODUCTS.map((product) => (
              <Link
                key={product.id}
                href={product.href}
                className="rounded-lg border border-white/8 px-3 py-3 hover:border-violet-400/40"
              >
                <p className="text-[14px] font-semibold text-white">{product.name}</p>
                <p className="mt-1 text-[12px] text-[#9b98a8]">{product.tagline}</p>
              </Link>
            ))}
          </div>
        </DataPanel>
      </div>
    </main>
  );
}
