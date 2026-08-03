"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  Boxes,
  Brain,
  ChevronRight,
  Code2,
  LayoutGrid,
  Lightbulb,
  ListTodo,
  Rocket,
  Sparkles,
  Workflow,
} from "lucide-react";
import {
  PIPELINE_SECTION,
  PIPELINE_STEPS,
} from "@/lib/marketing/pipeline-data";

const ICONS = {
  idea: Lightbulb,
  blueprint: LayoutGrid,
  list: ListTodo,
  nodes: Workflow,
  cube: Boxes,
  brain: Brain,
  sparkles: Sparkles,
  code: Code2,
  rocket: Rocket,
} as const;

const ICON_COLORS = [
  "#6ea8ff",
  "#a855f7",
  "#a855f7",
  "#ff2ec8",
  "#6ea8ff",
  "#a855f7",
  "#ff2ec8",
  "#6ea8ff",
  "#a855f7",
];

export default function PipelineSection() {
  const reduce = useReducedMotion();

  return (
    <section
      id="how-it-works"
      className="border-y border-white/[0.08] bg-[#090b11] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="text-[1.75rem] font-bold tracking-tight text-white sm:text-[2rem]">
            {PIPELINE_SECTION.title}
          </h2>
          <p className="mt-2 text-[15px] text-[#9b98a8]">{PIPELINE_SECTION.subtitle}</p>
        </div>

        <div className="mkt-scrollbar-hide -mx-5 mt-10 flex items-stretch gap-0 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
          {PIPELINE_STEPS.map((step, index) => {
            const Icon = ICONS[step.icon];
            const color = ICON_COLORS[index % ICON_COLORS.length];
            return (
              <motion.div
                key={step.id}
                className="flex shrink-0 items-center"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{
                  duration: reduce ? 0.2 : 0.45,
                  delay: reduce ? 0 : index * 0.05,
                }}
              >
                <article className="group flex w-[148px] flex-col rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[rgba(168,85,247,0.35)] hover:shadow-[0_0_28px_rgba(168,85,247,0.18)] sm:w-[156px]">
                  <span
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl"
                    style={{
                      background: `${color}18`,
                      color,
                      boxShadow: `inset 0 0 0 1px ${color}33, 0 0 16px ${color}22`,
                    }}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <p className="mt-3 text-[11px] font-semibold text-white">
                    <span className="text-[#6b7280]">{index + 1}.</span> {step.title}
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#6b7280]">
                    {step.description}
                  </p>
                </article>
                {index < PIPELINE_STEPS.length - 1 ? (
                  <ChevronRight
                    className="mx-1.5 h-4 w-4 shrink-0 text-[#4b5563] sm:mx-2"
                    aria-hidden
                  />
                ) : null}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
