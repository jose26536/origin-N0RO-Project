"use client";

import Image from "next/image";
import { motion } from "framer-motion";

type WelcomeScreenProps = {
  onStart: () => void;
  isStarting: boolean;
};

export function WelcomeScreen({ onStart, isStarting }: WelcomeScreenProps) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#05060a] px-6">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 60% 45% at 50% 20%, rgba(168,85,247,0.22), transparent 60%), radial-gradient(ellipse 40% 30% at 80% 80%, rgba(110,168,255,0.12), transparent 55%)",
        }}
      />

      <motion.div
        className="relative z-10 flex max-w-xl flex-col items-center text-center"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      >
        <Image
          src="/nor3.png"
          alt="N0RO"
          width={72}
          height={72}
          unoptimized
          priority
          className="mb-8 h-16 w-16 bg-transparent object-contain"
        />

        <motion.p
          className="mb-6 text-[13px] font-medium tracking-[0.14em] text-[#9b98a8]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15, duration: 0.7 }}
        >
          AUTONOMOUS AI ENGINEERING OS
        </motion.p>

        <motion.h1
          className="text-[clamp(2.75rem,9vw,4.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        >
          From idea to{" "}
          <span className="mkt-grad-text">production.</span>
        </motion.h1>

        <motion.p
          className="mt-5 max-w-md text-[15px] leading-relaxed text-[#9b98a8]"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8 }}
        >
          Enter the operating system — interview, blueprint, factories, and live
          execution in one workspace.
        </motion.p>

        <motion.button
          type="button"
          onClick={onStart}
          disabled={isStarting}
          className="mkt-grad-btn group relative mt-12 overflow-hidden rounded-full px-9 py-4 text-[15px] font-semibold text-white shadow-[0_0_36px_rgba(168,85,247,0.4)] transition-transform duration-300 enabled:hover:scale-[1.02] enabled:active:scale-[0.98] disabled:opacity-60"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.7 }}
          whileTap={{ scale: 0.98 }}
        >
          <span className="relative z-10">
            {isStarting ? "Starting…" : "Enter N0RO"}
          </span>
        </motion.button>
      </motion.div>
    </div>
  );
}
