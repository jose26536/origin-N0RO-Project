"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";
import { AiNativeBadge } from "@/components/noro-data/AiNativeBadge";
import { AiNativeAskBar } from "@/components/noro-data/AiNativeAskBar";
import { NORO_TRIAL } from "@/lib/noro-data/commercial-catalog";
import { HERO } from "@/lib/marketing/pipeline-data";
import HeroPlatform from "./hero-platform";
import HeroOrbit from "./hero-orbit";
import HeroFloatCards from "./hero-float-cards";

export default function HeroSection() {
  const reduce = useHydratedReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: stage,
    offset: ["start start", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 24]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.04]);

  return (
    <section
      className="relative flex min-h-dvh items-center overflow-hidden"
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
      <div
        className="pointer-events-none absolute inset-y-[10%] right-[8%] w-[28%] opacity-50"
        aria-hidden
        style={{
          background:
            "linear-gradient(180deg, transparent, rgba(168,85,247,0.18), rgba(46,127,255,0.12), transparent)",
          filter: "blur(28px)",
        }}
      />

      <div className="relative mx-auto flex w-full max-w-[1240px] flex-col items-center px-6 py-20 sm:px-10 sm:py-24 lg:px-16 lg:py-[88px]">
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
          <h1 className="noro-type-h0 mt-5">
            {HERO.headlineBefore}
            <span className="mt-1 block bg-[linear-gradient(90deg,#F8F9FB_0%,#A855F7_40%,#2E7FFF_70%,#00D9FF_100%)] bg-clip-text text-transparent">
              {HERO.headlineAccent}
            </span>
          </h1>
          <p className="noro-type-body-l mx-auto mt-5 max-w-[34rem]">
            Ask once — AI Native reads the objective, finds matching companies in the stored graph, and keeps every claim on evidence.
          </p>
          <motion.div
            className="mt-8"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : 0.12, ease: [0.4, 0, 0.2, 1] }}
          >
            <AiNativeAskBar />
          </motion.div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <Link href={HERO.primaryHref} className="noro-btn noro-btn-secondary min-w-[160px]">
              {HERO.primaryCta}
            </Link>
            <Link href={HERO.secondaryHref} className="text-[13px] font-medium text-[#A8AABC] transition-colors hover:text-[#F8F9FB]">
              {HERO.secondaryCta}
            </Link>
          </div>
          <p className="mt-5 text-[12px] text-[#6E7281]">
            {NORO_TRIAL.disclosure}
          </p>
        </motion.div>

        <motion.div
          ref={stage}
          className="relative z-10 mx-auto mt-10 h-[200px] w-[200px] overflow-visible sm:mt-12 sm:h-[280px] sm:w-[280px] lg:h-[340px] lg:w-[340px]"
          style={{ y, scale }}
          initial={reduce ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduce ? 0 : 0.55, delay: reduce ? 0 : 0.1, ease: [0.4, 0, 0.2, 1] }}
        >
          <HeroPlatform />
          <div className="hidden sm:block">
            <HeroOrbit />
          </div>
          <div className="pointer-events-none absolute inset-0 sm:hidden" aria-hidden>
            <div className="absolute inset-[18%] rounded-full border border-[rgba(124,92,255,0.28)]" />
            <div className="absolute inset-[32%] rounded-full border border-[rgba(0,217,255,0.2)]" />
          </div>
          <HeroFloatCards />
          <motion.div
            className="absolute inset-[24%] z-10 flex items-center justify-center sm:inset-[28%] lg:inset-[26%]"
            whileHover={reduce ? undefined : { scale: 1.03 }}
            style={{
              filter:
                "drop-shadow(0 20px 60px rgba(0,0,0,0.65)) drop-shadow(0 0 48px rgba(168,85,247,0.28)) drop-shadow(0 0 32px rgba(0,217,255,0.18))",
            }}
          >
            <Image
              src="/nor3.png"
              alt="NORO mark"
              width={1024}
              height={1024}
              priority
              unoptimized
              className="h-full w-full object-contain"
            />
          </motion.div>
        </motion.div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" aria-hidden>
        <span className="h-8 w-px bg-gradient-to-b from-transparent via-[#A855F7]/60 to-transparent" />
      </div>
    </section>
  );
}
