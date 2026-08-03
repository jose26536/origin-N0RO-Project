"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { APP_ENTRY, DESCRIBE_SECTION } from "@/lib/marketing/pipeline-data";

const toneClass = {
  blue: "bg-[#6ea8ff] shadow-[0_0_10px_rgba(110,168,255,0.7)]",
  orange: "bg-[#fb923c] shadow-[0_0_10px_rgba(251,146,60,0.7)]",
  green: "bg-[#34d399] shadow-[0_0_10px_rgba(52,211,153,0.7)]",
} as const;

export default function DescribeIdeaPanel() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [value, setValue] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    router.push(APP_ENTRY);
  }

  return (
    <motion.section
      className="rounded-[24px] border border-white/[0.08] bg-[#0e1118] p-7 shadow-[0_0_60px_rgba(168,85,247,0.08)] sm:p-8"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.5, delay: 0.08 }}
    >
      <span className="inline-flex rounded-full border border-[rgba(110,168,255,0.35)] bg-[rgba(110,168,255,0.1)] px-3 py-1 text-[11px] font-semibold text-[#6ea8ff]">
        {DESCRIBE_SECTION.badge}
      </span>
      <h2 className="mt-4 text-[1.55rem] font-bold tracking-tight text-white sm:text-[1.75rem]">
        {DESCRIBE_SECTION.title}
      </h2>
      <p className="mt-2 text-[13px] text-[#9b98a8]">{DESCRIBE_SECTION.example}</p>

      <form onSubmit={onSubmit} className="mt-6">
        <label htmlFor="describe-idea" className="sr-only">
          Describe your idea
        </label>
        <textarea
          id="describe-idea"
          rows={4}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={DESCRIBE_SECTION.placeholder}
          className="w-full resize-none rounded-2xl border border-white/[0.08] bg-[#05060a] px-4 py-3.5 text-sm text-white placeholder:text-[#6b7280] focus:border-[rgba(168,85,247,0.45)]"
        />
        <button
          type="submit"
          className="mkt-grad-btn mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-semibold text-white shadow-[0_0_32px_rgba(168,85,247,0.4)] transition-transform hover:-translate-y-0.5"
        >
          {DESCRIBE_SECTION.cta}
          <span aria-hidden>→</span>
        </button>
      </form>

      <ol className="mt-8 flex items-start justify-between gap-1">
        {DESCRIBE_SECTION.flow.map((node, i) => (
          <li key={node.id} className="flex flex-1 items-center gap-1.5">
            <div className="flex min-w-0 flex-col items-center text-center">
              <span
                className={`h-2.5 w-2.5 rounded-full ${toneClass[node.tone]}`}
                aria-hidden
              />
              <span className="mt-2 text-[10px] font-medium leading-tight text-[#9b98a8] sm:text-[11px]">
                {node.label}
              </span>
            </div>
            {i < DESCRIBE_SECTION.flow.length - 1 ? (
              <span className="mb-6 h-px flex-1 bg-white/10" aria-hidden />
            ) : null}
          </li>
        ))}
      </ol>
    </motion.section>
  );
}
