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
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 30]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.05]);

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: reduce ? { duration: 0.2 } : { staggerChildren: 0.08, delayChildren: 0.04 },
    },
  };

  const item = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 16 },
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
      style={{ background: "linear-gradient(180deg, #0A0E27 0%, #111629 100%)" }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,102,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,102,255,0.05) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse 70% 60% at 70% 45%, black, transparent)",
        }}
      />
      <div className="relative mx-auto grid w-full max-w-[1200px] items-center gap-12 px-6 py-24 sm:px-10 lg:grid-cols-2 lg:px-20 lg:py-[120px]">
        <motion.div variants={container} initial="hidden" animate="show">
          <motion.p
            variants={item}
            className="text-[1.25rem] font-bold tracking-[-0.03em] text-white sm:text-[1.5rem]"
          >
            {HERO.eyebrow}
          </motion.p>
          <motion.h1
            variants={item}
            className="mt-4 max-w-[16ch] text-[2.6rem] font-bold leading-[1.15] tracking-[-0.03em] text-white sm:text-[3.15rem] lg:text-[3.5rem] lg:leading-[1.2]"
          >
            {HERO.headlineBefore}
            <span className="mt-1 block text-[#00D9FF]">{HERO.headlineAccent}</span>
          </motion.h1>
          <motion.p variants={item} className="mt-6 max-w-[36rem] text-[1.125rem] leading-[1.6] text-[#A8AABC]">
            {HERO.subtext}
          </motion.p>
          <motion.div variants={item} className="mt-8 flex flex-wrap items-center gap-3">
            <Link href={HERO.primaryHref} className="noro-btn noro-btn-primary">
              {HERO.primaryCta}
            </Link>
            <Link href={HERO.secondaryHref} className="noro-btn noro-btn-secondary">
              {HERO.secondaryCta}
            </Link>
          </motion.div>
          <motion.p variants={item} className="mt-5 text-sm text-[#6E7281]">
            No credit card for the first Verify checks. Cancel a paid plan anytime from billing.
          </motion.p>
        </motion.div>

        <motion.div
          ref={stage}
          className="relative mx-auto h-[300px] w-[300px] sm:h-[400px] sm:w-[400px]"
          style={{ y, scale }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduce ? 0.2 : 0.5, ease: [0.4, 0, 0.2, 1] }}
        >
          <HeroPlatform />
          <motion.div
            className="absolute inset-[18%] z-10 flex items-center justify-center"
            whileHover={reduce ? undefined : { scale: 1.05 }}
            style={{ filter: "drop-shadow(0 0 24px rgba(0,102,255,0.35))" }}
          >
            <Image
              src="/nor3.png"
              alt="NORO mark"
              width={1024}
              height={1024}
              priority
              unoptimized
              className={`h-full w-full object-contain ${reduce ? "" : "noro-spin"}`}
            />
          </motion.div>
          <HeroOrbit />
        </motion.div>
      </div>
    </section>
  );
}
