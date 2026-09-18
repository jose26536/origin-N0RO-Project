"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { HERO } from "@/lib/marketing/pipeline-data";
import HeroPlatform from "./hero-platform";
import HeroOrbit from "./hero-orbit";

export default function HeroSection() {
  const reduce = useReducedMotion();

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: reduce
        ? { duration: 0.2 }
        : { staggerChildren: 0.08, delayChildren: 0.04 },
    },
  };

  const item = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 20 },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduce ? 0.25 : 0.55,
        ease: [0.22, 1, 0.36, 1] as const,
      },
    },
  };

  return (
    <section className="relative overflow-hidden" id="product">
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-[0.28]"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage:
            "radial-gradient(ellipse 75% 65% at 65% 40%, black, transparent)",
        }}
        animate={reduce ? undefined : { backgroundPosition: ["0px 0px", "56px 56px"] }}
        transition={
          reduce
            ? undefined
            : { duration: 28, repeat: Infinity, ease: "linear" }
        }
      />
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 72% 40%, rgba(168,85,247,0.22), transparent 60%), radial-gradient(ellipse 40% 35% at 15% 20%, rgba(255,46,200,0.1), transparent 55%)",
        }}
      />

      <div className="relative mx-auto grid max-w-[1180px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-8 lg:py-20 xl:py-24">
        <motion.div
          className="flex flex-col justify-center"
          variants={container}
          initial="hidden"
          animate="show"
        >
          <motion.div variants={item}>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#0e1118]/80 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c4c2d0] backdrop-blur">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#a855f7] shadow-[0_0_8px_#a855f7]"
                aria-hidden
              />
              {HERO.eyebrow}
            </span>
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-7 max-w-[640px] text-[3.15rem] font-black leading-[0.92] tracking-[-0.05em] text-white sm:text-[4.35rem] lg:text-[5.15rem]"
          >
            {HERO.headlineBefore}
            <br />
            <span className="mkt-grad-text">{HERO.headlineAccent}</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-6 max-w-[520px] text-[16px] leading-relaxed text-[#9b98a8] sm:text-[17px]"
          >
            {HERO.subtext}
          </motion.p>

          <motion.div variants={item} className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href={HERO.primaryHref}
              className="mkt-grad-btn inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white shadow-[0_0_32px_rgba(168,85,247,0.45)] transition-transform hover:-translate-y-0.5"
            >
              {HERO.primaryCta}
              <span aria-hidden>→</span>
            </Link>
            <Link
              href={HERO.secondaryHref}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.12] bg-transparent px-6 py-3.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.04]"
            >
              {HERO.secondaryCta}
            </Link>
          </motion.div>
        </motion.div>

        <motion.div
          className="relative mx-auto w-full max-w-[540px]"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduce ? 0.3 : 0.75, delay: 0.12 }}
        >
          <div className="relative aspect-square w-full">
            <HeroPlatform />

            <motion.div
              className="absolute inset-[16%] z-10 flex items-center justify-center bg-transparent"
              animate={reduce ? undefined : { y: [0, -7, 0] }}
              transition={
                reduce
                  ? undefined
                  : { duration: 6, repeat: Infinity, ease: "easeInOut" }
              }
            >
              <Image
                src="/nor3.png"
                alt="NORO"
                width={1024}
                height={1024}
                priority
                unoptimized
                placeholder="empty"
                className="h-full w-full bg-transparent object-contain"
                sizes="(max-width: 768px) 80vw, 420px"
              />
            </motion.div>

            <HeroOrbit />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
