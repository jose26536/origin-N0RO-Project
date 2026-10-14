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
      hint: "From the live owned corpus",
      accent: "#7C5CFF",
    },
    {
      icon: ShieldCheck,
      label: "Configured sources",
      value: metrics ? fmt(sourceCount) : "",
      hint: "Named in the source registry",
      accent: "#2E7FFF",
    },
    {
      icon: Activity,
      label: "Average confidence",
      value: metrics ? pct(metrics.averageConfidence) : "",
      hint: "Across stored companies",
      accent: "#00C853",
    },
    {
      icon: Radio,
      label: "Freshness",
      value: metrics ? pct(metrics.freshness) : "",
      hint: "Corpus freshness score",
      accent: "#00D9FF",
    },
  ];

  return (
    <section className="border-y border-[rgba(124,92,255,0.1)] bg-[#050609] py-20" aria-label="Trust">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <div className="mb-12 max-w-2xl">
          <p className="noro-caption">Trust architecture</p>
          <h2 className="noro-type-h2 mt-4">Provenance. Official sources. Confidence you can inspect.</h2>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.label} className="px-2 py-4">
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ background: `linear-gradient(135deg, ${card.accent}, #00D9FF)` }}
                  aria-hidden
                >
                  <Icon className="h-4 w-4 text-[#050609]" />
                </span>
                <p className="noro-type-stat mt-6" style={{ color: card.accent }}>
                  {status === "loading" ? (
                    <span className="noro-skeleton inline-block h-10 w-28" />
                  ) : (
                    card.value
                  )}
                </p>
                <p className="noro-caption mt-3">{card.label}</p>
                <p className="mt-2 text-xs text-[#6E7281]">{card.hint}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
