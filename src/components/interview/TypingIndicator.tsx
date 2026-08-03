"use client";

import { motion } from "framer-motion";

export function TypingIndicator() {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-800/80 ring-1 ring-white/10">
        <span className="h-2 w-2 rounded-full bg-stone-200 animate-pulse-soft" />
      </div>
      <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md bg-stone-900/80 px-4 py-3.5 ring-1 ring-white/[0.06]">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-stone-400"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
            transition={{
              duration: 1,
              repeat: Infinity,
              delay: i * 0.16,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>
    </div>
  );
}
