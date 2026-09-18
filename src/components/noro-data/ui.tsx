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
    primary:
      "bg-[var(--noro-accent)] text-white hover:bg-[var(--noro-accent-hover)] disabled:bg-[var(--noro-accent)]/40",
    secondary:
      "border border-white/12 bg-white/[0.03] text-white hover:bg-white/[0.06]",
    ghost: "text-[#9b98a8] hover:text-white",
    danger: "border border-rose-500/30 bg-rose-500/10 text-rose-100 hover:bg-rose-500/20",
  }[variant];
  return (
    <button
      className={ndCls(
        "inline-flex items-center justify-center rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function NdInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={ndCls(
        "w-full rounded-lg border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-[#6b7280] focus:border-violet-400/70",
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
    neutral: "border-white/10 text-[#9b98a8]",
    ok: "border-emerald-500/30 text-emerald-300",
    warn: "border-amber-500/30 text-amber-200",
    live: "border-violet-400/30 text-violet-200",
  }[tone];
  return (
    <span
      className={ndCls(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]",
        toneCls,
      )}
    >
      {children}
    </span>
  );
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

export function NdCode({ children }: { children: string }) {
  return (
    <pre className="overflow-auto rounded-xl border border-white/[0.06] bg-black p-4 font-mono text-[12px] leading-relaxed text-emerald-200">
      {children}
    </pre>
  );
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
    info: "border-violet-500/25 bg-violet-500/8 text-violet-100",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-100",
    danger: "border-rose-500/30 bg-rose-500/10 text-rose-100",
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
    <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
      <p className="text-sm font-medium text-white">{title}</p>
      <p className="mt-1 text-[13px] text-[#9b98a8]">{body}</p>
      {actions?.length ? (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {actions.map((action) => (
            <a
              key={action.href + action.label}
              href={action.href}
              className={ndCls(
                "rounded-lg px-4 py-2 text-[13px] font-semibold",
                action.primary
                  ? "bg-[var(--noro-accent)] text-white"
                  : "border border-white/12 text-white",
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
  return (
    <div className={ndCls("animate-pulse rounded-lg bg-white/[0.06]", className ?? "h-10")} />
  );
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
