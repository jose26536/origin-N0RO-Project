"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  BrainCircuit,
  Factory,
  PackageCheck,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { FEATURES, WHY_SECTION } from "@/lib/marketing/pipeline-data";

const ICONS = {
  prompt: Sparkles,
  workers: Users,
  pipeline: Factory,
  output: PackageCheck,
  shield: Shield,
  memory: BrainCircuit,
} as const;

const COLORS: Record<string, string> = {
  purple: "#a855f7",
  blue: "#6ea8ff",
  pink: "#ff2ec8",
  cyan: "#22d3ee",
  green: "#34d399",
  orange: "#fb923c",
};

export default function WhyNoroPanel() {
  const reduce = useReducedMotion();

  return (
    <motion.section
      id="features"
      className="rounded-[24px] border border-white/[0.08] bg-[#0e1118] p-7 sm:p-8"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.5 }}
    >
      <span className="inline-flex rounded-full border border-[rgba(168,85,247,0.35)] bg-[rgba(168,85,247,0.12)] px-3 py-1 text-[11px] font-semibold text-[#a855f7]">
        {WHY_SECTION.badge}
      </span>
      <h2 className="mt-4 text-[1.55rem] font-bold tracking-tight text-white sm:text-[1.75rem]">
        {WHY_SECTION.title}
      </h2>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2">
        {FEATURES.map((feature) => {
          const Icon = ICONS[feature.icon];
          const color = COLORS[feature.color] ?? "#a855f7";
          return (
            <li key={feature.id} className="flex gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  background: `${color}18`,
                  color,
                  boxShadow: `inset 0 0 0 1px ${color}33`,
                }}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div>
                <h3 className="text-[13px] font-semibold text-white">
                  {feature.title}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-[#9b98a8]">
                  {feature.description}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
