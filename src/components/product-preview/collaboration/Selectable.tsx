"use client";

import type { ReactNode } from "react";

export function Selectable({
  id,
  enabled,
  selected,
  locked,
  onSelect,
  children,
  className = "",
  label,
}: {
  id: string;
  enabled: boolean;
  selected: boolean;
  locked?: boolean;
  onSelect?: (id: string) => void;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      data-component-id={id}
      className={`relative ${className}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.(id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={label ?? `Select ${id}`}
      aria-pressed={selected}
    >
      {children}
      <span
        className={`pointer-events-none absolute inset-0 rounded-[inherit] transition ${
          selected
            ? "ring-2 ring-[#a855f7] ring-offset-2 ring-offset-transparent"
            : "hover:ring-1 hover:ring-[#6ea8ff]/70"
        } ${locked ? "bg-amber-500/5" : ""}`}
      />
      {selected ? (
        <span className="pointer-events-none absolute -top-2 left-2 rounded-full bg-[#a855f7] px-2 py-0.5 text-[9px] font-semibold text-white">
          {locked ? "Locked" : "Selected"}
        </span>
      ) : null}
    </div>
  );
}
