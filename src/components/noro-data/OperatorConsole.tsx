"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NdDialog } from "@/components/noro-data/ui";

type Payload = {
  metrics: {
    requests: number;
    errorRate: number;
    latencyP50: number;
    latencyP95: number;
    cacheHitRate: number;
    signups: number;
    activationRate: number;
    freeToPaidConversionRate: number;
    payingCustomers: number;
    milestoneTarget: number;
    supportTickets: number;
    providerFetches?: number;
    storeHits?: number;
    quotaUnits?: number;
    cacheHitRatio?: number;
    providerCostUsd?: number;
    byEndpoint: Array<{
      id: string;
      state: string;
      requests: number;
      errors: number;
      costUsd: number;
      assumedRevenueUsd: number;
    }>;
    accounts: Array<{
      id: string;
      email: string;
      credits: number;
      paidCentsLifetime: number;
      expansionFlag: string | null;
    }>;
  };
  payments?: Array<{
    id: string;
    accountId: string;
    packId: string;
    credits: number;
    amountCents: number;
    mode: string;
    createdAt: string;
  }>;
  webhooks?: Array<{
    type: string;
    livemode: boolean;
    outcome: string;
    createdAt: string;
  }>;
  capabilities: Array<{ id: string; state: string; legal: string }>;
  candidates: Array<{ id: string; title: string; priority: number; state: string }>;
  kill: string[];
  tickets: Array<{
    id: string;
    accountId: string;
    subject: string;
    body: string;
    status: string;
    createdAt: string;
    reply?: string;
  }>;
  policy: { marginFloorPctAt1000Customers: number; source: string };
  alerts?: Array<{ kind: string; level: string; message: string; source?: string }>;
  sources?: { live?: string[]; deferred?: string[] };
  flywheel?: {
    uniqueEntities?: number;
    relationships?: number;
    historicalSnapshots?: number;
    derivedIntelligenceRecords?: number;
    storeHitRatio?: number;
    providerCalls?: number;
    providerCallsAvoided?: number;
    averageSnapshotsPerEntity?: number;
  };
  ownedNetwork?: {
    report?: { canonicalCompanies?: number; rawRecords?: number; multiSourceCompanies?: number };
    orchestrator?: { paused?: boolean; runs?: number; policyBlocks?: number; spendUsd?: number };
    ingest?: {
      status?: string;
      production?: boolean;
      error?: string | null;
      flushedCompanies?: number;
    };
  };
};

type LaunchWindow = {
  window: string;
  REAL_VISITORS: number;
  SIGNED_IN_USERS: number;
  ACTIVATED_USERS: number;
  RETURNING_USERS: number;
  VERIFY_USERS: number;
  API_USERS: number;
  INTELLIGENCE_USERS: number;
  LEADS_USERS: number;
  TRIAL_CHECKOUT_STARTS: number;
  TRIALS_STARTED: number;
  PAID_USERS: number;
  MRR: number | null;
  FEEDBACK_RESPONSES: number;
  AVERAGE_RATING: number | null;
  "1_STAR": number;
  "2_STAR": number;
  "3_STAR": number;
  "4_STAR": number;
  "5_STAR": number;
};

export function OperatorConsole({ initial }: { initial: Payload }) {
  const [data, setData] = useState<Payload>(initial);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [killTarget, setKillTarget] = useState<{ target: string; on: boolean } | null>(null);
  const [launch, setLaunch] = useState<{
    last24h: LaunchWindow;
    last7d: LaunchWindow;
    allTime: LaunchWindow;
  } | null>(null);

  useEffect(() => {
    const key = (process.env.NEXT_PUBLIC_NORO_OPERATOR_KEY ?? "").trim();
    // Operator page is already gated server-side; refresh launch snapshot via same-origin cookie session is unavailable —
    // fetch without key shows DENIED; surface empty until operator key header is present in browser tooling.
    void fetch("/api/noro-data/launch", {
      headers: key ? { "x-noro-operator-key": key } : {},
    })
      .then(async (r) => {
        if (!r.ok) return;
        const json = (await r.json()) as {
          last24h: LaunchWindow;
          last7d: LaunchWindow;
          allTime: LaunchWindow;
        };
        setLaunch(json);
      })
      .catch(() => undefined);
  }, []);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/noro-data/operator", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 403) return;
    setData((await res.json()) as Payload);
  }

  const m = data.metrics;

  return (
    <div className="min-h-dvh bg-[#05060a] text-stone-100">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
              Internal only — never exposed externally
            </p>
            <h1 className="font-display text-[36px]">N0RO Data operator</h1>
            <p className="text-[13px] text-[var(--fg-4)]">
              Provider health, routing, spend, portfolio. Milestone {m.payingCustomers}/
              {m.milestoneTarget} paying customers.
            </p>
          </div>
          <div className="flex gap-4 text-[13px] text-[var(--fg-4)]">
            <Link href="/data/console" className="hover:text-[var(--fg-1)]">
              Customer console
            </Link>
            <Link href="/internal/proposals" className="hover:text-[var(--fg-1)]">
              Proposals
            </Link>
          </div>
        </header>

        <div className="mb-6 grid gap-4 md:grid-cols-4">
          <Tile label="Requests" value={String(m.requests)} />
          <Tile label="Cache hit" value={`${Math.round((m.cacheHitRate ?? 0) * 1000) / 10}%`} />
          <Tile label="Provider fetches" value={String(m.providerFetches ?? 0)} />
          <Tile label="Store hits" value={String(m.storeHits ?? 0)} />
          <Tile label="Quota units" value={String(m.quotaUnits ?? 0)} />
          <Tile
            label="Provider cache"
            value={`${Math.round((m.cacheHitRatio ?? 0) * 1000) / 10}%`}
          />
        </div>

        <section className="mb-8 rounded-2xl border border-violet-400/25 bg-violet-500/[0.06] p-5">
          <h2 className="text-sm font-semibold text-violet-200">Public launch dashboard</h2>
          <p className="mt-1 text-[12px] text-[var(--fg-4)]">
            Real visitors / activation / feedback. Internal/test traffic excluded when marked. MRR only
            from real Stripe payments — never invented.
          </p>
          {launch ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              {([launch.last24h, launch.last7d, launch.allTime] as LaunchWindow[]).map((w) => (
                <div key={w.window} className="rounded-xl border border-white/[0.08] bg-black/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--fg-3)]">
                    {w.window === "24h" ? "Last 24h" : w.window === "7d" ? "Last 7 days" : "All time"}
                  </p>
                  <dl className="mt-3 space-y-1 text-[12px] text-[var(--fg-2)]">
                    <div className="flex justify-between gap-2"><dt>REAL_VISITORS</dt><dd>{w.REAL_VISITORS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>SIGNED_IN_USERS</dt><dd>{w.SIGNED_IN_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>ACTIVATED_USERS</dt><dd>{w.ACTIVATED_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>RETURNING_USERS</dt><dd>{w.RETURNING_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>VERIFY_USERS</dt><dd>{w.VERIFY_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>API_USERS</dt><dd>{w.API_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>INTELLIGENCE_USERS</dt><dd>{w.INTELLIGENCE_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>LEADS_USERS</dt><dd>{w.LEADS_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>TRIAL_CHECKOUT_STARTS</dt><dd>{w.TRIAL_CHECKOUT_STARTS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>TRIALS_STARTED</dt><dd>{w.TRIALS_STARTED}</dd></div>
                    <div className="flex justify-between gap-2"><dt>PAID_USERS</dt><dd>{w.PAID_USERS}</dd></div>
                    <div className="flex justify-between gap-2"><dt>MRR</dt><dd>{w.MRR == null ? "—" : `$${w.MRR}`}</dd></div>
                    <div className="flex justify-between gap-2"><dt>FEEDBACK_RESPONSES</dt><dd>{w.FEEDBACK_RESPONSES}</dd></div>
                    <div className="flex justify-between gap-2"><dt>AVERAGE_RATING</dt><dd>{w.AVERAGE_RATING == null ? "—" : w.AVERAGE_RATING.toFixed(2)}</dd></div>
                    <div className="flex justify-between gap-2"><dt>1–5★</dt><dd>{w["1_STAR"]}/{w["2_STAR"]}/{w["3_STAR"]}/{w["4_STAR"]}/{w["5_STAR"]}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[12px] text-[var(--fg-4)]">
              Launch telemetry loads when operator key is available in this browser session. Data is
              written by public visit/feedback beacons regardless.
            </p>
          )}
        </section>

        <section className="mb-8 rounded-2xl border border-white/[0.08] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">N0RO Data asset</h2>
              <p className="mt-1 text-[12px] text-[var(--fg-4)]">
                Is the dataset becoming more valuable and cheaper to serve? Counts are
                real graph sizes, not a fabricated moat.
              </p>
            </div>
            <button
              type="button"
              className="rounded-full border border-white/[0.1] px-3 py-1.5 text-[12px] text-[var(--fg-2)]"
              onClick={() => void post({ action: "bootstrap_intelligence" })}
            >
              Bootstrap ECB 90d
            </button>
            <button
              type="button"
              className="rounded-full border border-white/[0.1] px-3 py-1.5 text-[12px] text-[var(--fg-2)]"
              onClick={() => void post({ action: "bootstrap_owned_network", secLimit: 120 })}
            >
              Acquire owned companies
            </button>
            <button
              type="button"
              className="rounded-full border border-emerald-400/30 px-3 py-1.5 text-[12px] text-emerald-200"
              onClick={() => void post({ action: "bootstrap_owned_network", production: true })}
            >
              Production ingest (no reset)
            </button>
          </div>
          <p className="mt-3 text-[12px] text-[var(--fg-4)]">
            Owned corpus {data.ownedNetwork?.report?.canonicalCompanies ?? 0} companies · raw{" "}
            {data.ownedNetwork?.report?.rawRecords ?? 0} · multi-source{" "}
            {data.ownedNetwork?.report?.multiSourceCompanies ?? 0} · agent runs{" "}
            {data.ownedNetwork?.orchestrator?.runs ?? 0} · policy blocks{" "}
            {data.ownedNetwork?.orchestrator?.policyBlocks ?? 0}
          </p>
          <p className="mt-1 text-[12px] text-[var(--fg-4)]">
            Ingest {data.ownedNetwork?.ingest?.status ?? "idle"}
            {data.ownedNetwork?.ingest?.production ? " · production" : ""}
            {data.ownedNetwork?.ingest?.error ? ` · ${data.ownedNetwork.ingest.error}` : ""}
            {typeof data.ownedNetwork?.ingest?.flushedCompanies === "number"
              ? ` · flushed ${data.ownedNetwork.ingest.flushedCompanies}`
              : ""}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Tile label="Entities" value={String(data.flywheel?.uniqueEntities ?? 0)} />
            <Tile label="Snapshots" value={String(data.flywheel?.historicalSnapshots ?? 0)} />
            <Tile label="Relationships" value={String(data.flywheel?.relationships ?? 0)} />
            <Tile label="Derived" value={String(data.flywheel?.derivedIntelligenceRecords ?? 0)} />
          </div>
          <p className="mt-3 text-[12px] text-[var(--fg-4)]">
            Store-hit ratio {Math.round((data.flywheel?.storeHitRatio ?? 0) * 1000) / 10}% ·
            provider calls {data.flywheel?.providerCalls ?? 0} · avoided{" "}
            {data.flywheel?.providerCallsAvoided ?? 0} · avg snapshots/entity{" "}
            {Math.round((data.flywheel?.averageSnapshotsPerEntity ?? 0) * 100) / 100}
          </p>
        </section>

        {(data.alerts ?? []).length > 0 ? (
          <section className="mb-8 rounded-2xl border border-amber-500/20 p-5">
            <h2 className="text-sm font-semibold">Alerts</h2>
            <ul className="mt-3 space-y-1 text-[12px] text-[var(--fg-3)]">
              {data.alerts!.map((alert, i) => (
                <li key={`${alert.kind}-${i}`}>
                  <span className="uppercase text-amber-200">{alert.level}</span> · {alert.kind}: {alert.message}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mb-8 rounded-2xl border border-white/[0.08] p-5">
          <h2 className="text-sm font-semibold">Kill switches</h2>
          <p className="mt-1 text-[12px] text-[var(--fg-4)]">Active: {data.kill.join(", ") || "none"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["global", ...data.capabilities.map((c) => c.id)].map((target) => {
              const on = data.kill.includes(target);
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => setKillTarget({ target, on: !on })}
                  className={`rounded-full px-3 py-1.5 text-[12px] ${
                    on ? "bg-rose-500/20 text-rose-200" : "border border-white/[0.1] text-[var(--fg-3)]"
                  }`}
                >
                  {on ? "Resume" : "Pause"} {target}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-white/[0.08] p-5">
          <h2 className="text-sm font-semibold">Payments / webhooks</h2>
          <p className="mt-1 text-[12px] text-[var(--fg-4)]">
            Provider cost ${((m.providerCostUsd ?? 0).toFixed(5))} · webhook outcomes are
            recorded without secrets.
          </p>
          <ul className="mt-3 space-y-1 text-[12px] text-[var(--fg-3)]">
            {(data.payments ?? []).slice(0, 8).map((p) => (
              <li key={p.id}>
                {p.createdAt.slice(0, 19)} · {p.packId} · {p.credits} cr · {p.amountCents}¢ · {p.mode}
              </li>
            ))}
            {(data.webhooks ?? []).slice(0, 8).map((w, i) => (
              <li key={`${w.createdAt}-${i}`}>
                {w.createdAt.slice(0, 19)} · {w.type} · {w.outcome} · livemode={String(w.livemode)}
              </li>
            ))}
            {(data.payments ?? []).length === 0 && (data.webhooks ?? []).length === 0 ? (
              <li>No payment or webhook receipts yet.</li>
            ) : null}
          </ul>
        </section>

        <section className="mb-8 overflow-hidden rounded-2xl border border-white/[0.08]">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.12em] text-[var(--fg-4)]">
              <tr>
                <th className="px-4 py-3">Capability</th>
                <th>State</th>
                <th>Reqs</th>
                <th>Errors</th>
                <th>COGS USD</th>
                <th>Assumed rev</th>
              </tr>
            </thead>
            <tbody>
              {m.byEndpoint.map((row) => (
                <tr key={row.id} className="border-t border-white/[0.06]">
                  <td className="px-4 py-2 font-mono text-[12px]">{row.id}</td>
                  <td>{row.state}</td>
                  <td>{row.requests}</td>
                  <td>{row.errors}</td>
                  <td>{row.costUsd.toFixed(5)}</td>
                  <td>{row.assumedRevenueUsd.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mb-8 rounded-2xl border border-white/[0.08] p-5">
          <h2 className="text-sm font-semibold">Priority board (Stage 3)</h2>
          <ul className="mt-3 space-y-2 text-[13px]">
            {[...data.candidates]
              .sort((a, b) => b.priority - a.priority)
              .map((c) => (
                <li key={c.id} className="flex justify-between gap-4">
                  <span>
                    {c.title}{" "}
                    <span className="text-[var(--fg-4)]">({c.state})</span>
                  </span>
                  <span className="font-mono text-violet-200">{c.priority}</span>
                </li>
              ))}
          </ul>
          <p className="mt-3 text-[11px] text-stone-600">{data.policy.source}</p>
        </section>

        <section className="mb-8 rounded-2xl border border-white/[0.08] p-5">
          <h2 className="text-sm font-semibold">Accounts / expansion pipeline</h2>
          <ul className="mt-3 space-y-2 text-[13px]">
            {m.accounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {a.email} · {a.credits} cr · paid {a.paidCentsLifetime}¢
                </span>
                <button
                  type="button"
                  className="rounded-full border border-white/[0.1] px-2 py-1 text-[11px]"
                  onClick={() =>
                    void post({
                      action: "flag_expansion",
                      accountId: a.id,
                      flag: a.expansionFlag ? null : "team-shaped",
                    })
                  }
                >
                  {a.expansionFlag ?? "flag team-shaped"}
                </button>
              </li>
            ))}
            {m.accounts.length === 0 ? (
              <li className="text-[var(--fg-4)]">No accounts yet.</li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.08] p-5">
          <h2 className="text-sm font-semibold">Support queue</h2>
          <div className="mt-3 space-y-4">
            {data.tickets.map((t) => (
              <div key={t.id} className="rounded-xl bg-stone-950/70 p-4 ring-1 ring-white/[0.06]">
                <p className="text-[13px] font-medium">{t.subject}</p>
                <p className="mt-1 text-[12px] text-[var(--fg-4)]">{t.body}</p>
                {t.reply ? (
                  <p className="mt-2 text-[12px] text-emerald-300">{t.reply}</p>
                ) : (
                  <form
                    className="mt-3 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void post({
                        action: "reply",
                        ticketId: t.id,
                        reply: reply[t.id] ?? "",
                      });
                    }}
                  >
                    <input
                      className="flex-1 rounded-lg border border-white/[0.1] bg-black px-3 py-2 text-[12px]"
                      placeholder="Personal reply — speed is a scored retention lever"
                      value={reply[t.id] ?? ""}
                      onChange={(e) =>
                        setReply((r) => ({ ...r, [t.id]: e.target.value }))
                      }
                    />
                    <button type="submit" className="rounded-full bg-white px-3 py-1 text-[12px] text-black">
                      Reply
                    </button>
                  </form>
                )}
              </div>
            ))}
            {data.tickets.length === 0 ? (
              <p className="text-[13px] text-[var(--fg-4)]">No tickets.</p>
            ) : null}
          </div>
        </section>
      </div>
      <NdDialog
        open={Boolean(killTarget)}
        title={killTarget?.on ? `Pause ${killTarget.target}?` : `Resume ${killTarget?.target}?`}
        body="This changes serving immediately for the selected capability or globally."
        confirmLabel="Confirm"
        danger={Boolean(killTarget?.on)}
        onCancel={() => setKillTarget(null)}
        onConfirm={() => {
          if (!killTarget) return;
          void post({ action: "kill", target: killTarget.target, on: killTarget.on }).then(() =>
            setKillTarget(null),
          );
        }}
      />
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-stone-950/70 p-4 ring-1 ring-white/[0.06]">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--fg-4)]">{label}</p>
      <p className="mt-2 font-display text-[28px] text-stone-50">{value}</p>
    </div>
  );
}
