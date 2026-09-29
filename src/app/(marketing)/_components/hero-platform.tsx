"use client";

import { useReducedMotion } from "framer-motion";

/** Soft bloom + floor disc under the operating-core logo. */
export default function HeroPlatform() {
  const reduce = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div
        className="absolute inset-[12%] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(124,92,255,0.35) 0%, rgba(46,127,255,0.18) 40%, rgba(0,217,255,0.1) 58%, transparent 72%)",
          opacity: reduce ? 0.55 : 0.85,
        }}
      />
      <div
        className="absolute inset-x-[14%] bottom-[6%] h-[26%] rounded-[100%]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(124,92,255,0.4) 0%, rgba(46,127,255,0.22) 40%, transparent 70%)",
          filter: "blur(8px)",
        }}
      />
      <div
        className="absolute inset-[20%] rounded-full"
        style={{
          boxShadow:
            "0 0 40px rgba(124,92,255,0.2), inset 0 0 40px rgba(0,217,255,0.06)",
        }}
      />
    </div>
  );
}
