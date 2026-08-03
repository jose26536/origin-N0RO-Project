"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

export function InteractiveCard({
  children,
  className = "",
  onClick,
  active = false,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const Comp = onClick ? motion.button : motion.div;
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`rounded-2xl border p-5 text-left backdrop-blur-md transition-colors ${
        active
          ? "border-[rgba(168,85,247,0.45)] bg-[rgba(168,85,247,0.1)] shadow-[0_0_32px_rgba(168,85,247,0.18)]"
          : "border-white/[0.08] bg-[#0e1118]/90 shadow-[0_16px_40px_rgba(0,0,0,0.35)] hover:border-[rgba(168,85,247,0.28)] hover:shadow-[0_0_28px_rgba(168,85,247,0.12)]"
      } ${onClick ? "cursor-pointer" : ""} ${className}`}
    >
      {children}
    </Comp>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  className = "",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`mkt-grad-btn inline-flex items-center justify-center rounded-full px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,0.35)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-full border border-white/[0.12] px-4 py-2.5 text-[13px] font-medium text-white transition hover:-translate-y-0.5 hover:bg-white/[0.04] disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#a855f7]">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="text-[1.55rem] font-bold tracking-[-0.03em] text-white">
          {title}
        </h2>
        {description ? (
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#9b98a8]">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "live" | "ok" | "warn" | "bad";
}) {
  const styles = {
    neutral: "bg-white/[0.06] text-[#9b98a8] ring-white/10",
    live: "bg-[rgba(168,85,247,0.15)] text-[#c4b5fd] ring-[rgba(168,85,247,0.3)]",
    ok: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/25",
    warn: "bg-amber-500/15 text-amber-200 ring-amber-500/25",
    bad: "bg-rose-500/15 text-rose-300 ring-rose-500/25",
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${styles[tone]}`}
    >
      {tone === "live" ? (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#a855f7]" />
      ) : null}
      {label}
    </span>
  );
}
