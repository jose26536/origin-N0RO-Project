"use client";

import { usePublicMetrics } from "./public-metrics-client";

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

export default function LandingMetrics() {
  const { metrics, status } = usePublicMetrics();
  if (status === "hidden") return null;

  const cards = metrics
    ? [
        { label: "Canonical companies", value: fmt(metrics.canonicalCompanies) },
        { label: "Historical snapshots", value: fmt(metrics.historicalSnapshots) },
        { label: "Change events", value: fmt(metrics.changeEvents) },
        { label: "Derived signals", value: fmt(metrics.signals) },
      ]
    : [
        { label: "Canonical companies", value: "—" },
        { label: "Historical snapshots", value: "—" },
        { label: "Change events", value: "—" },
        { label: "Derived signals", value: "—" },
      ];

  return (
    <section className="relative border-t border-white/[0.06] py-10 sm:py-12" aria-label="Live NORO corpus">
      <div className="mx-auto grid max-w-[1180px] grid-cols-2 gap-4 px-5 sm:px-8 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/80 px-4 py-5 backdrop-blur"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8b8a99]">{card.label}</p>
            <p className="mt-3 font-sans text-[1.85rem] font-black tabular-nums leading-none tracking-tight text-white sm:text-[2.15rem]">
              {status === "loading" ? (
                <span className="inline-block h-8 w-24 animate-pulse rounded bg-white/10" />
              ) : (
                card.value
              )}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
