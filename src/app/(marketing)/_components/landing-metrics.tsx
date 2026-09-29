"use client";

import { ShieldCheck, Database, Activity, Radio } from "lucide-react";
import { usePublicMetrics } from "./public-metrics-client";

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

function pct(value: number) {
  const n = value <= 1 ? value * 100 : value;
  return `${n.toFixed(1)}%`;
}

export default function LandingMetrics() {
  const { metrics, status } = usePublicMetrics();
  if (status === "hidden") return null;

  const sourceCount = metrics?.sources.length ?? 0;
  const cards = [
    {
      icon: Database,
      label: "Companies in graph",
      value: metrics ? fmt(metrics.canonicalCompanies) : "",
      hint: "Live owned corpus",
    },
    {
      icon: ShieldCheck,
      label: "Configured sources",
      value: metrics ? fmt(sourceCount) : "",
      hint: "Named in the source registry",
    },
    {
      icon: Activity,
      label: "Average confidence",
      value: metrics ? pct(metrics.averageConfidence) : "",
      hint: "Across stored companies",
    },
    {
      icon: Radio,
      label: "Freshness",
      value: metrics ? pct(metrics.freshness) : "",
      hint: "Corpus freshness score",
    },
  ];

  return (
    <section className="border-y border-[rgba(0,102,255,0.1)] bg-[#0A0E27] py-16" aria-label="Live NORO corpus">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-8">
        <div className="mb-8 max-w-2xl">
          <p className="noro-caption text-[#A8AABC]">Trust</p>
          <h2 className="mt-3 text-[2rem] font-semibold leading-[1.3] text-white">
            Provenance. Official sources. Confidence you can inspect.
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.label} className="noro-glass rounded-xl px-5 py-6">
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ background: "linear-gradient(135deg, #0066FF, #00D9FF)" }}
                  aria-hidden
                >
                  <Icon className="h-4 w-4 text-[#0A0E27]" />
                </span>
                <p className="mt-5 text-[2rem] font-semibold leading-none tracking-tight text-white tabular-nums">
                  {status === "loading" ? (
                    <span className="noro-skeleton inline-block h-8 w-24" />
                  ) : (
                    card.value
                  )}
                </p>
                <p className="noro-caption mt-3 text-[#A8AABC]">{card.label}</p>
                <p className="mt-2 text-xs text-[#6E7281]">{card.hint}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
