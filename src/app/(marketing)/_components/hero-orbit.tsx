"use client";

import { motion, useReducedMotion } from "framer-motion";

/** Orbit rings and data particles around the hero mark. */
export default function HeroOrbit() {
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
      <motion.div
        className="absolute inset-[8%] rounded-full border border-[rgba(0,102,255,0.28)]"
        animate={{ rotate: 360 }}
        transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-[#00D9FF] shadow-[0_0_12px_#00D9FF]" />
      </motion.div>
      <motion.div
        className="absolute inset-[18%] rounded-full border border-[rgba(157,78,221,0.35)]"
        animate={{ rotate: -360 }}
        transition={{ duration: 14, repeat: Infinity, ease: "linear", delay: 2 }}
      >
        <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#9D4EDD] shadow-[0_0_10px_#9D4EDD]" />
        <span className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#0066FF] shadow-[0_0_10px_#0066FF]" />
      </motion.div>
    </div>
  );
}
