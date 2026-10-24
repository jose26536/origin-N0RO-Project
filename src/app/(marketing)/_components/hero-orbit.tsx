"use client";

import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";
import { useEffect, useMemo, useRef, useState } from "react";

const PRODUCT_WORDS = [
  { label: "Data", angle: 0 },
  { label: "API", angle: 60 },
  { label: "Intelligence", angle: 120 },
  { label: "Leads", angle: 180 },
  { label: "Verified", angle: 240 },
  { label: "Evidence", angle: 300 },
] as const;

const RADIUS = 168;

/** Orbital system — logo stays fixed; rings, labels, and signals move. */
export default function HeroOrbit() {
  const reduce = useHydratedReducedMotion();
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [active, setActive] = useState<"inner" | "mid" | "outer" | null>(null);

  const particles = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        angle: (i / 28) * 360,
        size: 1.5 + (i % 3),
        delay: (i % 8) * 0.35,
        ring: i % 3,
      })),
    [],
  );

  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const midDeg = (((now - start) / 60000) * 360) % 360;
      PRODUCT_WORDS.forEach((word, i) => {
        const el = wordRefs.current[i];
        if (!el) return;
        const deg = word.angle + midDeg;
        const rad = ((deg - 90) * Math.PI) / 180;
        const x = Math.cos(rad) * RADIUS;
        const y = Math.sin(rad) * RADIUS;
        el.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  if (reduce) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
        <div className="absolute inset-[10%] rounded-full border border-[rgba(124,92,255,0.25)]" />
        <div className="absolute inset-[22%] rounded-full border border-[rgba(0,217,255,0.2)]" />
        {PRODUCT_WORDS.filter((_, i) => i % 2 === 0).map((word) => {
          const rad = ((word.angle - 90) * Math.PI) / 180;
          const x = Math.cos(rad) * 150;
          const y = Math.sin(rad) * 150;
          return (
            <span
              key={word.label}
              className="absolute left-1/2 top-1/2 text-[11px] font-light text-[#D4D7E3]"
              style={{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
            >
              {word.label}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-20" aria-hidden>
      <div
        className={`noro-orbit-inner absolute inset-[24%] rounded-full border border-[rgba(0,217,255,0.22)] transition-opacity duration-300 ${
          active && active !== "inner" ? "opacity-55" : "opacity-100"
        }`}
        onMouseEnter={() => setActive("inner")}
        onMouseLeave={() => setActive(null)}
      >
        <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-[#00D9FF] shadow-[0_0_12px_#00D9FF]" />
        <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#A855F7]/80" />
        <span className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#2E7FFF]" />
      </div>

      <div
        className={`absolute inset-[6%] rounded-full border border-[rgba(168,85,247,0.28)] transition-[opacity,box-shadow] duration-300 ${
          active === "mid" ? "shadow-[0_0_60px_rgba(168,85,247,0.28)]" : ""
        } ${active && active !== "mid" ? "opacity-55" : "opacity-100"}`}
        onMouseEnter={() => setActive("mid")}
        onMouseLeave={() => setActive(null)}
      />

      {PRODUCT_WORDS.map((word, i) => {
        const rad = ((word.angle - 90) * Math.PI) / 180;
        const x = Math.cos(rad) * RADIUS;
        const y = Math.sin(rad) * RADIUS;
        return (
          <span
            key={word.label}
            ref={(el) => {
              wordRefs.current[i] = el;
            }}
            className={`absolute left-1/2 top-1/2 whitespace-nowrap text-[11px] font-light tracking-[0.08em] text-[#D4D7E3] sm:text-[13px] ${
              active === "mid" ? "text-[#F8F9FB]" : ""
            }`}
            style={{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
          >
            {word.label}
          </span>
        );
      })}

      <div
        className={`noro-orbit-outer absolute inset-0 rounded-full border border-[rgba(46,127,255,0.16)] transition-opacity duration-300 ${
          active && active !== "outer" ? "opacity-55" : "opacity-100"
        }`}
        onMouseEnter={() => setActive("outer")}
        onMouseLeave={() => setActive(null)}
      >
        {particles.map((p) => (
          <span
            key={`o-${p.id}`}
            className="noro-twinkle absolute left-1/2 top-1/2 rounded-full"
            style={{
              width: p.size,
              height: p.size,
              background: p.ring === 1 ? "#A855F7" : p.ring === 2 ? "#2E7FFF" : "#00D9FF",
              transform: `rotate(${p.angle}deg) translateY(-198px)`,
              boxShadow:
                p.ring === 1
                  ? "0 0 6px rgba(168,85,247,0.55)"
                  : "0 0 6px rgba(0,217,255,0.45)",
              animationDelay: `${p.delay}s`,
              opacity: 0.45,
            }}
          />
        ))}
      </div>
    </div>
  );
}
