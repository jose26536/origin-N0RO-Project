"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  MousePointer2,
  Triangle,
  Waypoints,
} from "lucide-react";
import { WORKERS, WORKERS_SECTION } from "@/lib/marketing/pipeline-data";

function GithubGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.9 9.6.5.1.7-.2.7-.5v-1.9c-2.8.6-3.4-1.4-3.4-1.4-.4-1.1-1-1.4-1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.7.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.3 9.3 0 0 1 5 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5 4-1.3 6.9-5.1 6.9-9.6C22 6.6 17.5 2 12 2Z" />
    </svg>
  );
}

const ICONS = {
  cursor: MousePointer2,
  claude: Triangle,
  qa: CheckCircle2,
  github: GithubGlyph,
  supervisor: Waypoints,
} as const;

const COLORS: Record<string, string> = {
  blue: "#6ea8ff",
  orange: "#fb923c",
  green: "#34d399",
  purple: "#a855f7",
  gold: "#eab308",
};

export default function AiWorkersSection() {
  const reduce = useReducedMotion();

  return (
    <section className="py-16 sm:py-20" id="workers">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-[1.75rem] font-bold tracking-tight text-white sm:text-[2rem]">
            {WORKERS_SECTION.title}
          </h2>
          <p className="mt-2 text-[15px] text-[#9b98a8]">{WORKERS_SECTION.subtitle}</p>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WORKERS.map((worker, i) => {
            const Icon = ICONS[worker.icon];
            const color = COLORS[worker.color] ?? "#a855f7";
            return (
              <motion.li
                key={worker.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: reduce ? 0 : i * 0.06, duration: 0.4 }}
              >
                <article className="h-full rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5 transition-all duration-300 hover:-translate-y-1.5 hover:border-[rgba(168,85,247,0.35)] hover:shadow-[0_0_32px_rgba(168,85,247,0.16)]">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{
                      background: `${color}18`,
                      color,
                      boxShadow: `inset 0 0 0 1px ${color}33, 0 0 18px ${color}25`,
                    }}
                  >
                    {worker.icon === "github" ? (
                      <Icon className="h-4 w-4" />
                    ) : (
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </span>
                  <h3 className="mt-4 text-[14px] font-semibold text-white">
                    {worker.name}
                  </h3>
                  <p className="mt-0.5 text-[12px] font-medium" style={{ color }}>
                    {worker.role}
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-[#9b98a8]">
                    {worker.description}
                  </p>
                </article>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
