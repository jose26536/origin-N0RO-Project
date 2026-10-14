"use client";

import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";

/** Decorative glass panels — real NORO product concepts only, no fake metrics. */
const CARDS = [
  {
    id: "verify",
    title: "Verify",
    body: "Official registries · evidence on every field",
    accent: "#00C853",
    position: "left-[2%] top-[8%] sm:left-[-4%] sm:top-[10%]",
  },
  {
    id: "api",
    title: "API",
    body: "Production endpoints · provenance attached",
    accent: "#2E7FFF",
    position: "right-[0%] top-[28%] sm:right-[-8%] sm:top-[30%]",
  },
  {
    id: "intel",
    title: "Intelligence",
    body: "Ask the graph · grounded answers",
    accent: "#7C5CFF",
    position: "bottom-[4%] right-[6%] sm:bottom-[2%] sm:right-[-2%]",
  },
] as const;

export default function HeroFloatCards() {
  const reduce = useHydratedReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 z-30 hidden lg:block" aria-hidden>
      {CARDS.map((card, i) => (
        <div
          key={card.id}
          className={`noro-glass absolute max-w-[200px] rounded-2xl px-4 py-3 ${card.position} ${
            reduce ? "" : "noro-float-card"
          }`}
          style={{
            animationDelay: reduce ? undefined : `${i * 0.4}s`,
            borderColor: `${card.accent}44`,
            boxShadow: `0 12px 40px rgba(0,0,0,0.45), 0 0 24px ${card.accent}22`,
          }}
        >
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.14em]"
            style={{ color: card.accent }}
          >
            {card.title}
          </p>
          <p className="mt-1.5 text-[12px] leading-snug text-[#D4D7E3]">{card.body}</p>
        </div>
      ))}
    </div>
  );
}
