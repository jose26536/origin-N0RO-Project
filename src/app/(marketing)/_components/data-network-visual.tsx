"use client";

import { usePublicMetrics } from "./public-metrics-client";

const FLOW = [
  { id: "source", label: "Source" },
  { id: "network", label: "NORO data network" },
  { id: "graph", label: "Company graph" },
  { id: "history", label: "History" },
  { id: "signals", label: "Signals" },
  { id: "products", label: "API / Leads / Intelligence" },
] as const;

export default function DataNetworkVisual() {
  const { metrics, status } = usePublicMetrics();
  if (status === "hidden") return null;

  const countries = metrics?.countries ?? [];
  const sources = (metrics?.sources ?? []).filter((row) => row.records > 0 || row.status !== "RED");

  return (
    <section className="relative py-16 sm:py-20" id="network">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">
          One network
        </p>
        <h2 className="mt-3 max-w-3xl text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          Source to product, on one graph.
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#9b98a8]">
          NORO stores canonical companies with provenance. Counts below are live corpus
          totals. Geographic bars use stored country fields only — missing geography is omitted.
        </p>

        <ol className="mt-10 flex flex-wrap items-center gap-2">
          {FLOW.map((step, i) => (
            <li key={step.id} className="flex items-center gap-2">
              <span className="rounded-full border border-white/12 bg-[#0e1118] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
                {step.label}
              </span>
              {i < FLOW.length - 1 ? (
                <span className="hidden text-[#6ea8ff] sm:inline" aria-hidden>
                  →
                </span>
              ) : null}
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5 sm:p-6">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#8b8a99]">
              Stored country distribution
            </h3>
            {status === "loading" ? (
              <div className="mt-6 h-40 animate-pulse rounded-xl bg-white/5" />
            ) : countries.length ? (
              <ul className="mt-5 space-y-3">
                {countries.map((row) => {
                  const max = countries[0]?.count ?? 1;
                  return (
                    <li key={row.key}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-white">{row.key}</span>
                        <span className="font-mono tabular-nums text-[#9b98a8]">
                          {row.count.toLocaleString("en-US")}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#a855f7] to-[#6ea8ff]"
                          style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-5 text-[13px] text-[#9b98a8]">
                No stored country values are available to chart.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5 sm:p-6">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#8b8a99]">
              Owned source records
            </h3>
            {status === "loading" ? (
              <div className="mt-6 h-40 animate-pulse rounded-xl bg-white/5" />
            ) : (
              <ul className="mt-5 space-y-3">
                {sources.map((row) => (
                  <li key={row.sourceId} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[14px] font-medium text-white">{row.sourceName}</p>
                      <p className="mt-0.5 text-[12px] text-[#9b98a8]">{row.dataClass}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[13px] tabular-nums text-white">
                        {row.records.toLocaleString("en-US")}
                      </p>
                      <p
                        className={`text-[10px] font-bold uppercase tracking-[0.12em] ${
                          row.status === "GREEN"
                            ? "text-emerald-300"
                            : row.status === "YELLOW"
                              ? "text-amber-200"
                              : "text-rose-300"
                        }`}
                      >
                        {row.status}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
