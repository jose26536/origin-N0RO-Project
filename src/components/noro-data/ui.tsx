import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function ndCls(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function NdButton({
  variant = "primary",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles = {
    primary: "noro-btn-primary",
    secondary: "noro-btn-secondary",
    ghost: "noro-btn-ghost",
    danger: "border border-[#ff5c7a]/40 bg-[#ff5c7a]/12 text-[#ffd0d8] hover:bg-[#ff5c7a]/20",
  }[variant];
  return (
    <button className={ndCls("noro-btn", styles, className)} {...props}>
      {children}
    </button>
  );
}

export function NdInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={ndCls(
        "h-12 w-full rounded-xl border border-[rgba(124,92,255,0.16)] bg-[rgba(10,14,39,0.72)] px-3.5 text-sm text-white outline-none placeholder:text-[#6E7281] transition-[border-color,box-shadow] duration-150 focus:border-2 focus:border-[#7C5CFF] focus:shadow-[0_0_20px_rgba(124,92,255,0.3)]",
        props.className,
      )}
    />
  );
}

export function NdCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={ndCls(
        "rounded-xl border border-[var(--noro-border)] bg-[var(--noro-surface)] p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function NdBadge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "ok" | "warn" | "live";
  children: ReactNode;
}) {
  const toneCls = {
    neutral: "noro-chip-inactive",
    ok: "noro-chip-active",
    warn: "noro-chip-ambiguous",
    live: "noro-chip-confirmed",
  }[tone];
  return <span className={ndCls("noro-chip", toneCls)}>{children}</span>;
}

export function NdTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: readonly string[];
  value: string;
  onChange: (tab: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          onClick={() => onChange(tab)}
          className={ndCls(
            "rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
            value === tab ? "bg-white text-black" : "text-[#9b98a8] hover:text-white",
          )}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

export function NdCode({ children, className }: { children: string; className?: string }) {
  return <pre className={ndCls("noro-code", className)}>{children}</pre>;
}

export function NdMetric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <NdCard className="p-4">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">{label}</p>
      <p className="mt-2 font-display text-[28px] leading-none text-white">{value}</p>
      {hint ? <p className="mt-2 text-[12px] text-[#6b7280]">{hint}</p> : null}
    </NdCard>
  );
}

export function NdAlert({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn" | "danger";
  children: ReactNode;
}) {
  const toneCls = {
    info: "border-[rgba(124,92,255,0.3)] bg-[rgba(124,92,255,0.08)] text-[#dce9ff]",
    warn: "border-[rgba(245,185,66,0.35)] bg-[rgba(245,185,66,0.1)] text-[#fff4d6]",
    danger: "border-[rgba(255,92,122,0.35)] bg-[rgba(255,92,122,0.1)] text-[#ffd0d8]",
  }[tone];
  return (
    <div className={ndCls("rounded-xl border px-4 py-3 text-[13px] leading-relaxed", toneCls)}>
      {children}
    </div>
  );
}

export function NdEmpty({
  title,
  body,
  actions,
}: {
  title: string;
  body: string;
  actions?: Array<{ href: string; label: string; primary?: boolean }>;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[rgba(124,92,255,0.2)] px-4 py-16 text-center">
      <p className="text-[2rem] font-semibold text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-[1rem] leading-[1.6] text-[#A8AABC]">{body}</p>
      {actions?.length ? (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {actions.map((action) => (
            <a
              key={action.href + action.label}
              href={action.href}
              className={ndCls(
                "noro-btn",
                action.primary ? "noro-btn-primary" : "noro-btn-secondary",
              )}
            >
              {action.label}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function NdSkeleton({ className }: { className?: string }) {
  return <div className={ndCls("noro-skeleton", className ?? "h-10")} />;
}

export function NdStatus({
  ok,
  label,
}: {
  ok: boolean;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-[#9b98a8]">
      <span className={ndCls("h-1.5 w-1.5 rounded-full", ok ? "bg-emerald-400" : "bg-rose-400")} />
      {label}
    </span>
  );
}

export function NdDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0e1118] p-5">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#9b98a8]">{body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <NdButton type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </NdButton>
          <NdButton
            type="button"
            variant={danger ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </NdButton>
        </div>
      </div>
    </div>
  );
}
