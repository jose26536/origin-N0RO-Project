import type { ReactNode } from "react";
import Link from "next/link";
import { ndCls, NdButton, NdCard } from "./ui";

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
    <div className="rounded-xl border border-[var(--noro-border)] bg-[var(--noro-surface)] px-4 py-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8b8a99]">{label}</p>
      <p className="mt-2 font-sans text-[28px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[32px]">
        {value}
      </p>
      {hint ? <p className="mt-2 text-[12px] leading-snug text-[#9b98a8]">{hint}</p> : null}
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
        "rounded-xl border border-[var(--noro-border)] bg-[var(--noro-surface)] p-4 sm:p-5",
        className,
      )}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {kicker ? (
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--noro-accent)]">
              {kicker}
            </p>
          ) : null}
          <h2 className="text-[15px] font-semibold text-white">{title}</h2>
        </div>
        {action}
      </header>
      {children}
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
          : "border-white/10 text-[#9b98a8]";
  return (
    <span className={ndCls("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]", tone)}>
      {status}
    </span>
  );
}

export function ConfidenceBadge({ value }: { value: number | null | undefined }) {
  if (value == null || Number.isNaN(value)) return null;
  const pct = value <= 1 ? Math.round(value * 100) : Math.round(value);
  const tone = pct >= 70 ? "text-emerald-200" : pct >= 40 ? "text-amber-200" : "text-[#9b98a8]";
  return <span className={ndCls("font-mono text-[12px] font-semibold tabular-nums", tone)}>{pct}%</span>;
}

export function FreshnessBadge({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-[12px] text-[#6b7280]">Not verified</span>;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return <span className="font-mono text-[12px] text-[#9b98a8]">{value}</span>;
  const hours = (Date.now() - ts) / 3_600_000;
  const label = hours < 24 ? `${Math.max(1, Math.round(hours))}h` : `${Math.max(1, Math.round(hours / 24))}d`;
  return <span className="font-mono text-[12px] text-[#9b98a8]">{label}</span>;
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
      className="grid w-full grid-cols-1 gap-2 rounded-lg border border-transparent px-3 py-2.5 text-left hover:border-white/10 hover:bg-white/[0.03] sm:grid-cols-[1.4fr_0.8fr_0.7fr_0.5fr_0.4fr]"
    >
      <span>
        <span className="block text-[13px] font-semibold text-white">{name}</span>
        <span className="mt-0.5 block font-mono text-[11px] text-[#6b7280]">{id}</span>
      </span>
      <span className="text-[12px] text-[#c4c2d0]">{domain || "—"}</span>
      <span className="text-[12px] text-[#9b98a8]">
        {[location, industry].filter(Boolean).join(" · ") || "—"}
      </span>
      <ConfidenceBadge value={confidence} />
      <span className="text-[12px] text-[#9b98a8]">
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
        <p className="mt-0.5 text-[12px] text-[#9b98a8]">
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
      <p className="text-[13px] text-[#9b98a8]">
        No graph edges from stored fields. NORO does not invent relationships.
      </p>
    );
  }
  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.06] bg-black/30 px-4 py-6">
      <div className="flex flex-col items-center gap-5">
        <div className="rounded-full border border-violet-400/40 bg-violet-500/15 px-4 py-2 text-[13px] font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,0.25)]">
          {center}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {edges.map((edge) => (
            <div
              key={edge.id}
              className="rounded-lg border border-white/10 bg-[#0e1118] px-3 py-2 text-center"
            >
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6b7280]">{edge.rel}</p>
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
      <p className="text-[13px] text-[#9b98a8]">
        No historical snapshots or change events are stored for this company.
      </p>
    );
  }
  return (
    <ol className="space-y-3 border-l border-white/10 pl-4">
      {events.map((event) => (
        <li key={event.id} className="relative">
          <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[var(--noro-accent)]" />
          <p className="text-[11px] font-mono text-[#6b7280]">{event.at}</p>
          <p className="text-[13px] text-white">{event.title}</p>
          {event.detail ? <p className="text-[12px] text-[#9b98a8]">{event.detail}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function AskNoroInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  busy,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  busy?: boolean;
}) {
  return (
    <form
      className="flex w-full items-center gap-2 rounded-2xl border border-white/10 bg-[#0b0d12] px-3 py-2 shadow-[0_0_40px_rgba(168,85,247,0.08)] focus-within:border-violet-400/50"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Ask NORO about companies, markets, signals or people..."}
        className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[14px] text-white outline-none placeholder:text-[#6b7280]"
      />
      <NdButton type="submit" disabled={busy || !value.trim()} className="shrink-0">
        Ask
      </NdButton>
    </form>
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
    <div className="rounded-xl border border-dashed border-white/10 px-5 py-10 text-center">
      <p className="text-[15px] font-semibold text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#9b98a8]">{body}</p>
      {actions?.length ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {actions.map((action) => (
            <Link
              key={action.href + action.label}
              href={action.href}
              className={ndCls(
                "rounded-lg px-4 py-2 text-[13px] font-semibold",
                action.primary
                  ? "bg-[var(--noro-accent)] text-white hover:bg-[var(--noro-accent-hover)]"
                  : "border border-white/12 text-white hover:bg-white/[0.04]",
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
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[12px] text-[#c4c2d0]">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      {credits.toLocaleString()} credits
    </span>
  );
}

export function StatusIndicator({ live, label }: { live: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-[#9b98a8]">
      <span className={ndCls("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-[#6b7280]")} />
      {label}
    </span>
  );
}

export function DistributionBars({ rows }: { rows: Array<{ key: string; count: number }> }) {
  const max = rows[0]?.count ?? 0;
  if (!rows.length || max <= 0) {
    return <p className="text-[13px] text-[#9b98a8]">No stored distribution for this dimension.</p>;
  }
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-white">{row.key}</span>
            <span className="font-mono tabular-nums text-[#9b98a8]">{row.count.toLocaleString()}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a855f7] to-[#6ea8ff]"
              style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export { NdCard };
