"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  getAnalysisStatus,
  startBrainAnalysis,
} from "@/lib/actions/brain";
import {
  ANALYSIS_STAGES,
  type AnalysisStageId,
} from "@/lib/brain/types";

type AnalysisProgressProps = {
  projectId: string;
  onReady: () => void;
};

export function AnalysisProgress({
  projectId,
  onReady,
}: AnalysisProgressProps) {
  const [stage, setStage] = useState<AnalysisStageId | "complete" | null>(
    "business",
  );
  const [stageIndex, setStageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function boot() {
      try {
        await startBrainAnalysis(projectId);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to start analysis.",
          );
        }
      }
    }

    async function poll() {
      try {
        const status = await getAnalysisStatus(projectId);
        if (cancelled) return;
        setStage(status.stage);
        setStageIndex(status.stageIndex);
        if (status.ready) {
          onReady();
          return;
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Analysis status unavailable.",
          );
        }
      }
      timer = window.setTimeout(() => {
        void poll();
      }, 900);
    }

    void boot().then(() => void poll());

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [onReady, projectId]);

  const progress = useMemo(() => {
    return Math.min(stageIndex / ANALYSIS_STAGES.length, 0.98);
  }, [stageIndex]);

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.035]" />

      <motion.div
        className="relative z-10 w-full max-w-lg"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-10 text-center">
          <motion.div
            className="mb-6 text-5xl"
            animate={{ scale: [1, 1.05, 1], opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
          >
            🧠
          </motion.div>
          <h1 className="font-display text-[clamp(1.75rem,5vw,2.5rem)] tracking-[-0.03em] text-stone-50">
            N0RO is analysing your startup...
          </h1>
          <p className="mt-3 text-[14px] text-stone-500">
            Building your Blueprint — one specialist at a time.
          </p>
        </div>

        <div className="mb-8 h-[2px] overflow-hidden rounded-full bg-stone-800">
          <motion.div
            className="h-full bg-stone-200"
            initial={false}
            animate={{ width: `${Math.max(progress, 0.06) * 100}%` }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        <ul className="space-y-3">
          {ANALYSIS_STAGES.map((item, index) => {
            const done = index < stageIndex;
            const active = item.id === stage;
            return (
              <motion.li
                key={item.id}
                className="flex items-center gap-4 rounded-2xl px-4 py-3 ring-1 ring-white/[0.04]"
                animate={{
                  backgroundColor: active
                    ? "rgba(28,25,23,0.85)"
                    : "rgba(0,0,0,0)",
                  opacity: done || active ? 1 : 0.4,
                }}
                transition={{ duration: 0.35 }}
              >
                <StatusDot done={done} active={active} />
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[14px] tracking-[-0.01em] ${
                      active ? "text-stone-100" : "text-stone-400"
                    }`}
                  >
                    {item.label}
                  </p>
                  <AnimatePresence mode="wait">
                    {active ? (
                      <motion.p
                        key="desc"
                        className="mt-0.5 text-[12px] text-stone-500"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                      >
                        {item.description}
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </div>
                {active ? <Pulse /> : null}
              </motion.li>
            );
          })}
        </ul>

        {error ? (
          <p className="mt-6 text-center text-[13px] text-red-400/90">{error}</p>
        ) : null}
      </motion.div>
    </div>
  );
}

function StatusDot({ done, active }: { done: boolean; active: boolean }) {
  return (
    <span
      className={`flex h-2.5 w-2.5 shrink-0 rounded-full ${
        done
          ? "bg-stone-200"
          : active
            ? "bg-stone-100 animate-pulse-soft"
            : "bg-stone-700"
      }`}
    />
  );
}

function Pulse() {
  return (
    <span className="flex items-center gap-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1 w-1 rounded-full bg-stone-400"
          animate={{ opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </span>
  );
}
