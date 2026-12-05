"use client";

import { PublicMetricsProvider, usePublicMetrics } from "../_components/public-metrics-client";

function fmt(n: number) {
  return n.toLocaleString("en-US");
}
function pct(v: number) {
  return `${(v <= 1 ? v * 100 : v).toFixed(1)}%`;
}

function Inner() {
  const { metrics, status } = usePublicMetrics();
  if (status === "hidden") return null;
  // Nothing to report from an empty corpus; never show zeros as if they were a result.
  if (status === "ready" && (!metrics || metrics.canonicalCompanies === 0)) return null;
  const items = metrics
    ? [
        { label: "Canonical companies", value: fmt(metrics.canonicalCompanies) },
        { label: "Historical snapshots", value: fmt(metrics.historicalSnapshots) },
        { label: "Multi-source companies", value: fmt(metrics.multiSourceCompanies) },
        { label: "Average confidence", value: pct(metrics.averageConfidence) },
      ]
    : null;
  return (
    <section className="border-y border-[var(--line-1)] bg-[var(--ink-0)]" aria-label="Live corpus">
      <div className="n-container grid gap-8 py-12 lg:grid-cols-[260px_1fr] lg:items-center">
        <div>
          <p className="n-eyebrow flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2BD982] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2BD982]" />
            </span>
            Live corpus
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--fg-3)]">Read from the production graph when this page loads. Nothing here is a projection.</p>
        </div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--line-1)] bg-[var(--line-1)] md:grid-cols-4">
          {(items ?? [0, 1, 2, 3].map((i) => ({ label: `m${i}`, value: "" }))).map((it) => (
            <div key={it.label} className="bg-[var(--ink-1)] px-5 py-5">
              <dd className="text-[26px] font-semibold tracking-[-0.03em] tabular-nums">
                {status === "loading" ? <span className="n-skel inline-block h-7 w-24" /> : it.value}
              </dd>
              <dt className="n-mono mt-1 text-[10.5px] uppercase tracking-[0.1em] text-[var(--fg-3)]">{items ? it.label : " "}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function LiveMetrics() {
  return (
    <PublicMetricsProvider>
      <Inner />
    </PublicMetricsProvider>
  );
}
