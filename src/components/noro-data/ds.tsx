import type { ReactNode } from "react";
import Link from "next/link";
import { ndCls, NdCard } from "./ui";

export function DataMetric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="n-kpi">
      <p className="n-kpi__label">{label}</p>
      <p className="n-kpi__value">{value}</p>
      {hint ? <p className="n-kpi__hint">{hint}</p> : null}
    </div>
  );
}

export function DataPanel({
  title,
  kicker,
  action,
  children,
  className,
}: {
  title: string;
  kicker?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={ndCls(
        "n-panel",
        className,
      )}
    >
      <header className="n-panel__head flex-wrap">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="n-panel__title">{title}</h2>
          {kicker ? <span className="n-chip n-chip--mono !h-5 !px-2 text-[var(--fg-3)]">{kicker}</span> : null}
        </div>
        {action}
      </header>
      <div className="n-panel__body">{children}</div>
    </section>
  );
}

export function SourceBadge({ status }: { status: string }) {
  const tone =
    status === "GREEN"
      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
      : status === "YELLOW"
        ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
        : status === "RED" || status === "UNKNOWN"
          ? "border-rose-400/30 bg-rose-400/10 text-rose-200"
          : "border-white/10 text-[var(--fg-3)]";
  return (
    <span className={ndCls("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]", tone)}>
      {status}
    </span>
  );
}

export function ConfidenceBadge({ value }: { value: number | null | undefined }) {
  if (value == null || Number.isNaN(value)) return null;
  const pct = value <= 1 ? Math.round(value * 100) : Math.round(value);
  const tone = pct >= 70 ? "text-emerald-200" : pct >= 40 ? "text-amber-200" : "text-[var(--fg-3)]";
  return <span className={ndCls("font-mono text-[12px] font-semibold tabular-nums", tone)}>{pct}%</span>;
}

export function FreshnessBadge({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-[12px] text-[var(--fg-4)]">Not verified</span>;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return <span className="font-mono text-[12px] text-[var(--fg-3)]">{value}</span>;
  return <span className="font-mono text-[12px] text-[var(--fg-3)]">{value.slice(0, 10)}</span>;
}

export function CompanyRow({
  name,
  id,
  domain,
  location,
  industry,
  confidence,
  sources,
  freshness,
  onOpen,
}: {
  name: string;
  id: string;
  domain?: string | null;
  location?: string | null;
  industry?: string | null;
  confidence?: number | null;
  sources?: string[];
  freshness?: string | null;
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="grid w-full grid-cols-1 gap-2 rounded-lg border border-transparent px-3 py-2.5 text-left hover:border-[var(--line-2)] hover:bg-white/[0.03] sm:grid-cols-[1.4fr_0.8fr_0.7fr_0.5fr_0.4fr]"
    >
      <span>
        <span className="block text-[13px] font-semibold text-white">{name}</span>
        <span className="mt-0.5 block font-mono text-[11px] text-[var(--fg-4)]">{id}</span>
      </span>
      <span className="text-[12px] text-[var(--fg-2)]">{domain || "—"}</span>
      <span className="text-[12px] text-[var(--fg-3)]">
        {[location, industry].filter(Boolean).join(" · ") || "—"}
      </span>
      <ConfidenceBadge value={confidence} />
      <span className="text-[12px] text-[var(--fg-3)]">
        {sources?.length ? `${sources.length} src` : "—"} · <FreshnessBadge value={freshness} />
      </span>
    </button>
  );
}

export function SignalRow({
  name,
  kind,
  observedAt,
  detail,
}: {
  name: string;
  kind: string;
  observedAt?: string;
  detail?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/[0.04] py-2.5 last:border-0">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-white">{name}</p>
        <p className="mt-0.5 text-[12px] text-[var(--fg-3)]">
          {kind}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      {observedAt ? <FreshnessBadge value={observedAt} /> : null}
    </div>
  );
}

export function GraphPanel({
  center,
  edges,
}: {
  center: string;
  edges: Array<{ id: string; label: string; rel: string }>;
}) {
  if (!edges.length) {
    return (
      <p className="text-[13px] text-[var(--fg-3)]">
        No graph edges from stored fields. N0RO does not invent relationships.
      </p>
    );
  }
  return (
    <div className="n-dots-bg relative overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] px-4 py-8">
      <div className="flex flex-col items-center gap-5">
        <div className="rounded-full border border-[#7C5CFF]/50 bg-[#7C5CFF]/15 px-4 py-2 text-[13px] font-semibold text-white shadow-[0_0_24px_rgba(124,92,255,0.3)]">
          {center}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {edges.map((edge) => (
            <div
              key={edge.id}
              className="rounded-lg border border-[var(--line-2)] bg-[var(--ink-2)] px-3 py-2 text-center"
            >
              <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--fg-4)]">{edge.rel}</p>
              <p className="mt-1 text-[12px] text-white">{edge.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HistoryTimeline({
  events,
}: {
  events: Array<{ id: string; at: string; title: string; detail?: string }>;
}) {
  if (!events.length) {
    return (
      <p className="text-[13px] text-[var(--fg-3)]">
        No historical snapshots or change events are stored for this company.
      </p>
    );
  }
  return (
    <ol className="n-timeline">
      {events.map((event) => (
        <li key={event.id} className="n-timeline__item">
          <span className="n-timeline__dot" />
          <p className="n-mono text-[11px] text-[var(--fg-3)]">{event.at}</p>
          <p className="mt-0.5 text-[13px] text-[var(--fg-1)]">{event.title}</p>
          {event.detail ? <p className="text-[12px] text-[var(--fg-3)]">{event.detail}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function EmptyState({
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
      <span className="n-empty__icon">
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" strokeDasharray="2.5 2" /></svg>
      </span>
      <p className="text-[14.5px] font-semibold tracking-tight text-[var(--fg-1)]">{title}</p>
      <p className="mx-auto max-w-md text-[13px] leading-relaxed text-[var(--fg-3)]">{body}</p>
      {actions?.length ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {actions.map((action) => (
            <Link
              key={action.href + action.label}
              href={action.href}
              className={ndCls(
                "n-btn n-btn--sm",
                action.primary ? "n-btn--primary" : "n-btn--secondary",
              )}
            >
              {action.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function CreditIndicator({ credits }: { credits: number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[12px] text-[var(--fg-2)]">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      {credits.toLocaleString()} credits
    </span>
  );
}

export function StatusIndicator({ live, label }: { live: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-[var(--fg-3)]">
      <span className={ndCls("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-[var(--fg-4)]")} />
      {label}
    </span>
  );
}

export function DistributionBars({ rows }: { rows: Array<{ key: string; count: number }> }) {
  const max = rows[0]?.count ?? 0;
  if (!rows.length || max <= 0) {
    return <p className="text-[13px] text-[var(--fg-3)]">No stored distribution for this dimension.</p>;
  }
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-white">{row.key}</span>
            <span className="font-mono tabular-nums text-[var(--fg-3)]">{row.count.toLocaleString()}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#00D9FF]"
              style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export { NdCard };
