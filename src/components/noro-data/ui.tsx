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
        "n-input",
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
        "n-card p-5",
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
    <div className="n-tabs flex-wrap">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          onClick={() => onChange(tab)}
          className="n-tab"
          data-active={value === tab ? "true" : "false"}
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
      <p className="n-kpi__label">{label}</p>
      <p className="n-kpi__value">{value}</p>
      {hint ? <p className="n-kpi__hint">{hint}</p> : null}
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
    <div className="n-empty">
      <p className="text-[16px] font-semibold text-[var(--fg-1)]">{title}</p>
      <p className="mx-auto max-w-md text-[13px] leading-relaxed text-[var(--fg-3)]">{body}</p>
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
    <span className="inline-flex items-center gap-2 text-[12px] text-[var(--fg-3)]">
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
      <div className="n-card n-card--raised w-full max-w-md p-6">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--fg-3)]">{body}</p>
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
