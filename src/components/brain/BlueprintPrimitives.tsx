"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

type BlueprintSectionProps = {
  eyebrow: string;
  title: string;
  children: ReactNode;
  delay?: number;
};

export function BlueprintSection({
  eyebrow,
  title,
  children,
  delay = 0,
}: BlueprintSectionProps) {
  return (
    <motion.section
      className="border-t border-white/[0.06] py-12 sm:py-16"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <p className="mb-3 text-[12px] uppercase tracking-[0.18em] text-stone-500">
        {eyebrow}
      </p>
      <h2 className="font-display text-[clamp(1.75rem,4vw,2.35rem)] tracking-[-0.03em] text-stone-50">
        {title}
      </h2>
      <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-stone-300">
        {children}
      </div>
    </motion.section>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="mb-2 text-[12px] uppercase tracking-[0.14em] text-stone-500">
        {label}
      </p>
      <div className="text-stone-200">{children}</div>
    </div>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-stone-500" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function ChipRow({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full bg-stone-900/80 px-3 py-1.5 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          {item}
        </span>
      ))}
    </div>
  );
}
