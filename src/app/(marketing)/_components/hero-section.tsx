"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { HERO } from "@/lib/marketing/pipeline-data";
import HeroPlatform from "./hero-platform";
import HeroOrbit from "./hero-orbit";

export default function HeroSection() {
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: stage,
    offset: ["start start", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 24]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.04]);

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: reduce ? { duration: 0.2 } : { staggerChildren: 0.09, delayChildren: 0.05 },
    },
  };

  const item = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 18 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: reduce ? 0.2 : 0.5, ease: [0.4, 0, 0.2, 1] as const },
    },
  };

  return (
    <section
      className="relative flex min-h-dvh items-center overflow-hidden"
      id="product"
      style={{ background: "linear-gradient(180deg, #0A0E1F 0%, #050609 100%)" }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(rgba(124,92,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(124,92,255,0.04) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage: "radial-gradient(ellipse 65% 55% at 72% 48%, black, transparent)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1240px] items-center gap-12 px-6 py-24 sm:px-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-8 lg:px-16 lg:py-[100px]">
        <motion.div className="max-w-[600px]" variants={container} initial="hidden" animate="show">
          <motion.p variants={item} className="text-[15px] font-semibold tracking-[0.12em] text-[#F8F9FB]">
            {HERO.eyebrow}
          </motion.p>
          <motion.h1 variants={item} className="noro-type-h0 mt-5">
            {HERO.headlineBefore}
            <span className="mt-1 block bg-[linear-gradient(90deg,#F8F9FB_0%,#7C5CFF_55%,#00D9FF_100%)] bg-clip-text text-transparent">
              {HERO.headlineAccent}
            </span>
          </motion.h1>
          <motion.p variants={item} className="noro-type-body-l mt-6 max-w-[34rem]">
            {HERO.subtext}
          </motion.p>
          <motion.p variants={item} className="noro-type-body-s mt-3 max-w-[32rem]">
            AI-powered insights grounded in official sources. Evidence on every field.
          </motion.p>
          <motion.div variants={item} className="mt-10 flex flex-wrap items-center gap-4">
            <Link href={HERO.primaryHref} className="noro-btn noro-btn-primary min-w-[180px]">
              {HERO.primaryCta}
            </Link>
            <Link href={HERO.secondaryHref} className="noro-btn noro-btn-secondary min-w-[160px]">
              {HERO.secondaryCta}
            </Link>
          </motion.div>
          <motion.p variants={item} className="mt-5 text-[13px] text-[#6E7281]">
            No credit card for the first Verify checks. Cancel anytime from billing.
          </motion.p>
        </motion.div>

        <motion.div
          ref={stage}
          className="relative mx-auto h-[280px] w-[280px] sm:h-[360px] sm:w-[360px] lg:h-[420px] lg:w-[420px]"
          style={{ y, scale }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduce ? 0.2 : 0.55, ease: [0.4, 0, 0.2, 1] }}
        >
          <HeroPlatform />
          <HeroOrbit />
          <motion.div
            className="absolute inset-[28%] z-10 flex items-center justify-center sm:inset-[26%]"
            whileHover={reduce ? undefined : { scale: 1.04 }}
            style={{
              filter: "drop-shadow(0 20px 60px rgba(0,0,0,0.6)) drop-shadow(0 0 40px rgba(124,92,255,0.25))",
            }}
          >
            <Image
              src="/nor3.png"
              alt="NORO operating core"
              width={1024}
              height={1024}
              priority
              unoptimized
              className={`h-full w-full object-contain ${reduce ? "" : "noro-spin"}`}
            />
          </motion.div>
        </motion.div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" aria-hidden>
        <span className="h-8 w-px bg-gradient-to-b from-transparent via-[#7C5CFF]/60 to-transparent" />
      </div>
    </section>
  );
}
