"use client";

import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";

/** Radar floor + cinematic bloom under the fixed 3D NORO mark. */
export default function HeroPlatform() {
  const reduce = useHydratedReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div
        className="absolute inset-[8%] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(168,85,247,0.38) 0%, rgba(124,92,255,0.28) 28%, rgba(46,127,255,0.16) 48%, rgba(0,217,255,0.1) 62%, transparent 74%)",
          opacity: reduce ? 0.5 : 0.9,
        }}
      />
      <div
        className="absolute inset-x-[8%] bottom-[2%] h-[42%]"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% 80%, rgba(124,92,255,0.45) 0%, rgba(46,127,255,0.2) 35%, transparent 70%)",
          filter: "blur(10px)",
        }}
      />
      {/* Horizontal radar rings (operating-core floor) */}
      <div className="absolute inset-x-[10%] bottom-[8%] h-[38%] [perspective:520px]">
        <div
          className={`absolute inset-x-0 bottom-0 mx-auto h-[70%] w-full origin-bottom ${
            reduce ? "" : "noro-radar-spin"
          }`}
          style={{ transform: "rotateX(72deg)" }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
              style={{
                width: `${48 + i * 13}%`,
                height: `${48 + i * 13}%`,
                borderColor:
                  i % 2 === 0 ? "rgba(0,217,255,0.28)" : "rgba(124,92,255,0.22)",
                boxShadow:
                  i === 0 ? "0 0 20px rgba(0,217,255,0.15)" : "none",
              }}
            />
          ))}
        </div>
      </div>
      <div
        className="absolute inset-[18%] rounded-full"
        style={{
          boxShadow:
            "0 0 50px rgba(168,85,247,0.18), inset 0 0 50px rgba(0,217,255,0.06)",
        }}
      />
    </div>
  );
}
