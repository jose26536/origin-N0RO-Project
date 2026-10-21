"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useState } from "react";
import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";
import { AiNativeBadge } from "@/components/noro-data/AiNativeBadge";
import { AiNativeAskBar } from "@/components/noro-data/AiNativeAskBar";
import { AgentGlobe, type GlobePhase } from "@/components/noro-data/AgentGlobe";
import { NORO_TRIAL } from "@/lib/noro-data/commercial-catalog";
import { HERO } from "@/lib/marketing/pipeline-data";

const PHASE_LABEL: Record<GlobePhase, string> = {
  idle: "Awaiting objective",
  understand: "Reading the objective",
  search: "Searching graph formations",
  reflect: "Reflecting on matches",
  apply: "Preparing next action",
  done: "Ready",
};

export default function HeroSection() {
  const reduce = useHydratedReducedMotion();
  const [globePhase, setGlobePhase] = useState<GlobePhase>("idle");
  const working = globePhase === "understand" || globePhase === "search";

  return (
    <section
      className="relative flex min-h-dvh items-start overflow-hidden sm:items-center"
      id="product"
      style={{ background: "linear-gradient(180deg, #050609 0%, #0A0E1F 42%, #050609 100%)" }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(rgba(124,92,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(124,92,255,0.05) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse 70% 60% at 70% 48%, black, transparent)",
        }}
      />

      <div className="relative mx-auto flex w-full max-w-[1240px] flex-col items-center px-6 pb-16 pt-16 sm:px-10 sm:pb-20 sm:pt-20 lg:px-16 lg:pb-24 lg:pt-24">
        <motion.div
          className="relative z-20 mx-auto w-full max-w-[720px] text-center"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.45, ease: [0.4, 0, 0.2, 1] }}
        >
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-[15px] font-semibold tracking-[0.12em] text-[#F8F9FB]">
              {HERO.eyebrow}
            </span>
            <AiNativeBadge />
          </div>
          <h1 className="noro-type-h0 mt-4 sm:mt-5">
            {HERO.headlineBefore}
            <span className="mt-1 block bg-[linear-gradient(90deg,#F8F9FB_0%,#A855F7_40%,#2E7FFF_70%,#00D9FF_100%)] bg-clip-text text-transparent">
              {HERO.headlineAccent}
            </span>
          </h1>
          <p className="noro-type-body-l mx-auto mt-4 max-w-[34rem] sm:mt-5">
            Ask once — AI Native reads the objective, finds matching companies in the stored graph, and keeps every claim on evidence.
          </p>
          <motion.div
            className="mt-6 sm:mt-8"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : 0.12, ease: [0.4, 0, 0.2, 1] }}
          >
            <AiNativeAskBar onGlobePhase={setGlobePhase} />
          </motion.div>
        </motion.div>

        {/* Dominant visual in first viewport — never Framer-fade from opacity 0. */}
        <div
          className="relative z-10 mx-auto mt-8 h-[260px] w-full max-w-[720px] overflow-hidden rounded-2xl border border-white/10 bg-[#07080e] sm:mt-10 sm:h-[340px] lg:h-[400px]"
          data-agent-globe="true"
          data-globe-phase={globePhase}
          aria-label="N0RO AI agent evidence globe"
        >
          <div className="nx-landing-globe">
            <AgentGlobe phase={globePhase} keptRatio={1} />
            <div className="nx-hud nx-hud--tl">
              <span className="nx-hud__brand">N0RO</span>
              <span className="nx-hud__dim">AI agent</span>
            </div>
            <div className="nx-hud nx-hud--tr">
              <span className={`nx-live ${working ? "nx-live--on" : ""}`} />
              {working ? "Working" : "Ready"}
            </div>
            <div className="nx-hud nx-hud--bl">
              <span className="nx-hud__phase">{PHASE_LABEL[globePhase]}</span>
            </div>
            <div className="nx-hud nx-hud--br">
              <span className="nx-hud__dim">Store-only · no paid calls without approval</span>
            </div>
          </div>
        </div>

        <div className="relative z-20 mt-6 flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href={HERO.primaryHref} className="noro-btn noro-btn-secondary min-w-[160px]">
              {HERO.primaryCta}
            </Link>
            <Link href={HERO.secondaryHref} className="text-[13px] font-medium text-[#A8AABC] transition-colors hover:text-[#F8F9FB]">
              {HERO.secondaryCta}
            </Link>
          </div>
          <p className="text-[12px] text-[#6E7281]">{NORO_TRIAL.disclosure}</p>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" aria-hidden>
        <span className="h-8 w-px bg-gradient-to-b from-transparent via-[#A855F7]/60 to-transparent" />
      </div>
    </section>
  );
}
