"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Bot,
  FileCheck2,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  APP_ENTRY,
  DEMO_HREF,
  HERO,
  HERO_FLOAT_CARDS,
  HERO_STATS,
} from "@/lib/marketing/pipeline-data";
import HeroPlatform from "./hero-platform";

const floatCardShell =
  "rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl";

function FloatCard({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      animate={reduce ? undefined : { y: [0, -8, 0] }}
      transition={
        reduce
          ? undefined
          : {
              duration: 5.2 + delay,
              repeat: Infinity,
              ease: "easeInOut",
              delay,
            }
      }
    >
      {children}
    </motion.div>
  );
}

function SprintCard() {
  return (
    <>
      <p className="text-[10px] font-medium uppercase tracking-wide text-[#6b7280]">
        {HERO_FLOAT_CARDS.sprint.label}
      </p>
      <p className="mt-1 text-[15px] font-semibold text-white">
        {HERO_FLOAT_CARDS.sprint.value}
      </p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[#6ea8ff] shadow-[0_0_12px_rgba(110,168,255,0.7)]"
          style={{ width: `${HERO_FLOAT_CARDS.sprint.progress}%` }}
        />
      </div>
    </>
  );
}

function WorkersCard() {
  return (
    <>
      <p className="text-[10px] font-medium uppercase tracking-wide text-[#6b7280]">
        {HERO_FLOAT_CARDS.workers.label}
      </p>
      <p className="mt-1 text-[15px] font-semibold text-white">
        {HERO_FLOAT_CARDS.workers.value}
      </p>
      <div className="mt-2.5 flex items-center">
        {["#ff2ec8", "#a855f7", "#6ea8ff", "#34d399"].map((c, i) => (
          <span
            key={c}
            className="inline-block h-6 w-6 rounded-full border-2 border-[#0e1118]"
            style={{
              background: c,
              marginLeft: i === 0 ? 0 : -8,
              boxShadow: `0 0 8px ${c}88`,
            }}
            aria-hidden
          />
        ))}
        <span className="ml-1.5 text-[10px] font-medium text-[#9b98a8]">
          {HERO_FLOAT_CARDS.workers.extra}
        </span>
      </div>
    </>
  );
}

function ReadinessCard() {
  return (
    <>
      <p className="text-[10px] font-medium uppercase tracking-wide text-[#6b7280]">
        {HERO_FLOAT_CARDS.readiness.label}
      </p>
      <p className="mt-1 text-[15px] font-semibold text-white">
        {HERO_FLOAT_CARDS.readiness.value}
      </p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[#34d399] shadow-[0_0_12px_rgba(52,211,153,0.65)]"
          style={{ width: `${HERO_FLOAT_CARDS.readiness.progress}%` }}
        />
      </div>
    </>
  );
}

const STAT_ICONS = {
  workers: Bot,
  sprints: Sparkles,
  output: FileCheck2,
  security: ShieldCheck,
} as const;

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
      {/* Moving grid */}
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

      <div className="relative mx-auto grid max-w-[1180px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-6 lg:py-20 xl:py-24">
        <motion.div
          className="flex flex-col justify-center"
          variants={container}
          initial="hidden"
          animate="show"
        >
          <motion.div variants={item}>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#0e1118]/80 px-3.5 py-1.5 text-[12px] font-medium text-[#9b98a8] backdrop-blur">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#a855f7] shadow-[0_0_8px_#a855f7]"
                aria-hidden
              />
              {HERO.eyebrow}
            </span>
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-6 max-w-[560px] text-[2.4rem] font-extrabold leading-[1.08] text-white sm:text-[3rem] lg:text-[3.35rem]"
          >
            {HERO.headlineBefore}{" "}
            <span className="mkt-grad-text">{HERO.headlineAccent}</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-5 max-w-[480px] text-[15px] leading-relaxed text-[#9b98a8] sm:text-base"
          >
            {HERO.subtext}
          </motion.p>

          <motion.div variants={item} className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={APP_ENTRY}
              className="mkt-grad-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-[0_0_32px_rgba(168,85,247,0.45)] transition-transform hover:-translate-y-0.5"
            >
              {HERO.primaryCta}
              <span aria-hidden>→</span>
            </Link>
            <a
              href={DEMO_HREF}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.12] bg-transparent px-5 py-3 text-sm font-medium text-white transition-all hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.04]"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/20">
                <Play className="h-3 w-3 fill-white text-white" />
              </span>
              {HERO.secondaryCta}
            </a>
          </motion.div>

          <motion.ul
            variants={item}
            className="mt-10 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4"
          >
            {HERO_STATS.map((stat) => {
              const Icon = STAT_ICONS[stat.icon];
              return (
                <li key={stat.id} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0e1118] text-[#a855f7] shadow-[0_0_16px_rgba(168,85,247,0.15)]">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </span>
                  <span className="text-[11px] font-medium leading-snug text-[#9b98a8]">
                    {stat.label}
                  </span>
                </li>
              );
            })}
          </motion.ul>
        </motion.div>

        <motion.div
          className="relative mx-auto w-full max-w-[520px]"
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

            <FloatCard
              delay={0}
              className={`absolute left-0 top-[8%] z-20 hidden w-[150px] md:block ${floatCardShell}`}
            >
              <SprintCard />
            </FloatCard>
            <FloatCard
              delay={0.7}
              className={`absolute right-0 top-[24%] z-20 hidden w-[150px] md:block ${floatCardShell}`}
            >
              <WorkersCard />
            </FloatCard>
            <FloatCard
              delay={1.3}
              className={`absolute bottom-[10%] right-2 z-20 hidden w-[168px] md:block ${floatCardShell}`}
            >
              <ReadinessCard />
            </FloatCard>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 md:hidden">
            <div className={floatCardShell}>
              <SprintCard />
            </div>
            <div className={floatCardShell}>
              <WorkersCard />
            </div>
            <div className={floatCardShell}>
              <ReadinessCard />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
