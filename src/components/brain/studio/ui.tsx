"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import type { WorkspaceStatus } from "./types";

export function StatusBadge({ status }: { status: WorkspaceStatus }) {
  const label =
    status === "approved"
      ? "Approved"
      : status === "in_review"
        ? "In review"
        : "Draft";
  const tone =
    status === "approved"
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/20"
      : status === "in_review"
        ? "bg-amber-500/15 text-amber-200 ring-amber-500/20"
        : "bg-white/[0.06] text-stone-300 ring-white/10";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] tracking-wide ring-1 ${tone}`}
    >
      {label}
    </span>
  );
}

/** Glass panel matching marketing landing language. */
export function StudioCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-md ${className}`}
    >
      {children}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <StudioCard className="transition-all duration-300 hover:-translate-y-0.5 hover:border-[rgba(168,85,247,0.28)] hover:shadow-[0_0_28px_rgba(168,85,247,0.12)]">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
        {label}
      </p>
      <p className="mt-3 text-[1.65rem] font-semibold tracking-[-0.03em] text-white">
        {value}
      </p>
      {hint ? <p className="mt-2 text-[13px] text-[#9b98a8]">{hint}</p> : null}
    </StudioCard>
  );
}

export function ScoreGauge({
  label,
  value,
  size = 88,
}: {
  label: string;
  value: number;
  size?: number;
}) {
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const gradId = `noro-gauge-${label.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff2ec8" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#6ea8ff" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="-mt-[4.6rem] mb-8 text-center">
        <p className="text-[1.35rem] font-semibold text-white">{value}</p>
      </div>
      <p className="text-[12px] text-[#9b98a8]">{label}</p>
    </div>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === "P0"
      ? "bg-gradient-to-r from-[#a855f7] to-[#6ea8ff] text-white"
      : priority === "P1"
        ? "bg-white/[0.08] text-stone-200"
        : "bg-transparent text-[#9b98a8] ring-1 ring-white/10";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] ${tone}`}>
      {priority}
    </span>
  );
}

export function PanelTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-6">
      {eyebrow ? (
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#a855f7]">
          {eyebrow}
        </p>
      ) : null}
      <h3 className="text-[1.5rem] font-bold tracking-[-0.03em] text-white">
        {title}
      </h3>
      {description ? (
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#9b98a8]">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <StudioCard className="flex flex-col items-start gap-4 border-[rgba(168,85,247,0.2)] bg-gradient-to-br from-[rgba(168,85,247,0.08)] via-[#0e1118] to-[rgba(110,168,255,0.06)] py-10">
      <div>
        <h4 className="text-[1.1rem] font-semibold text-white">{title}</h4>
        <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-[#9b98a8]">
          {description}
        </p>
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mkt-grad-btn rounded-full px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,0.35)] transition-transform hover:-translate-y-0.5"
        >
          {actionLabel}
        </button>
      ) : null}
    </StudioCard>
  );
}

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.06] ${className}`}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-3">
        <SkeletonBlock className="h-3 w-28" />
        <SkeletonBlock className="h-8 w-72" />
        <SkeletonBlock className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-28" />
        ))}
      </div>
      <SkeletonBlock className="h-64" />
    </div>
  );
}
