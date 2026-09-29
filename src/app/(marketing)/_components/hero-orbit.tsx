"use client";

import { useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";

const PRODUCT_WORDS = [
  { label: "Data", angle: 0 },
  { label: "API", angle: 90 },
  { label: "Leads", angle: 180 },
  { label: "Intelligence", angle: 270 },
] as const;

/** Three orbital rings: data particles, product words, outer signal accents. */
export default function HeroOrbit() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<"inner" | "mid" | "outer" | null>(null);

  const particles = useMemo(
    () =>
      Array.from({ length: reduce ? 10 : 40 }, (_, i) => ({
        id: i,
        angle: (i / 40) * 360,
        size: 2 + (i % 3),
        delay: (i % 8) * 0.35,
        ring: i % 3,
      })),
    [reduce],
  );

  if (reduce) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
        <div className="absolute inset-[10%] rounded-full border border-[rgba(124,92,255,0.25)]" />
        <div className="absolute inset-[22%] rounded-full border border-[rgba(0,217,255,0.2)]" />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-20" aria-hidden>
      {/* Ring 1 — inner data, 45s CCW */}
      <div
        className={`noro-orbit-inner absolute inset-[24%] rounded-full border border-[rgba(0,217,255,0.22)] transition-opacity duration-300 ${
          active && active !== "inner" ? "opacity-55" : "opacity-100"
        }`}
        onMouseEnter={() => setActive("inner")}
        onMouseLeave={() => setActive(null)}
      >
        <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-[#00D9FF] shadow-[0_0_12px_#00D9FF]" />
        <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#00D9FF]/70" />
        <span className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#2E7FFF]" />
      </div>

      {/* Ring 2 — product words, 60s CW; labels counter-rotate to stay upright */}
      <div
        className={`noro-orbit-mid absolute inset-[6%] rounded-full border border-[rgba(124,92,255,0.28)] transition-[opacity,box-shadow] duration-300 ${
          active === "mid" ? "shadow-[0_0_60px_rgba(124,92,255,0.25)]" : ""
        } ${active && active !== "mid" ? "opacity-55" : "opacity-100"}`}
        onMouseEnter={() => setActive("mid")}
        onMouseLeave={() => setActive(null)}
      >
        {PRODUCT_WORDS.map((word) => (
          <span
            key={word.label}
            className="absolute left-1/2 top-1/2"
            style={{
              // Place on ring, then undo the placement angle so the label starts upright;
              // noro-orbit-mid-counter cancels the parent's continuous spin.
              transform: `rotate(${word.angle}deg) translateY(-168px) rotate(-${word.angle}deg)`,
            }}
          >
            <span
              className={`noro-orbit-mid-counter block -translate-x-1/2 whitespace-nowrap text-[12px] font-light tracking-[0.06em] text-[#D4D7E3] sm:text-[14px] ${
                active === "mid" ? "text-[#F8F9FB]" : ""
              }`}
            >
              {word.label}
            </span>
          </span>
        ))}
      </div>

      {/* Ring 3 — outer signals, 90s CCW */}
      <div
        className={`noro-orbit-outer absolute inset-0 rounded-full border border-[rgba(46,127,255,0.14)] transition-opacity duration-300 ${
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
              background: p.ring === 1 ? "#7C5CFF" : "#00D9FF",
              transform: `rotate(${p.angle}deg) translateY(-198px)`,
              boxShadow:
                p.ring === 1
                  ? "0 0 6px rgba(124,92,255,0.5)"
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
