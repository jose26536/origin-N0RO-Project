"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { CapabilitySpec } from "@/lib/noro-data/types";

type Snap = {
  account: {
    id: string;
    email: string;
    plan: string;
    creditBalance: number;
  };
  keys: Array<{
    id: string;
    name: string;
    prefix: string;
    revokedAt: string | null;
    createdAt: string;
    plaintextOnce: string | null;
  }>;
  usage: Array<{
    id: string;
    endpoint: string;
    status: string;
    credits: number;
    cacheHit: boolean;
    errorCode?: string;
    createdAt: string;
  }>;
  tickets: Array<{
    id: string;
    subject: string;
    body: string;
    status: string;
    reply?: string;
    createdAt: string;
  }>;
  nearCeiling: boolean;
  capabilities: CapabilitySpec[];
  packs: ReadonlyArray<{ id: string; credits: number; priceUsd: number }>;
  billing?: { mode: string; configured: boolean; notice: string; blocked: string | null };
};

const TABS = ["Overview", "Keys", "Playground", "Usage", "Billing", "Support"] as const;

export function CustomerConsole({ initial }: { initial: Snap | null }) {
  const [email, setEmail] = useState("");
  const [snap, setSnap] = useState<Snap | null>(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [play, setPlay] = useState({
    endpoint: "fx.latest",
    input: '{"base":"EUR"}',
    result: "",
  });

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/noro-data/console", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as Snap & { ok: boolean; error?: string };
      if (!res.ok || json.ok === false) {
        setError(json.error ?? "Request failed");
        return;
      }
      setSnap(json);
    } finally {
      setBusy(false);
    }
  }

  const spec = useMemo(
    () => snap?.capabilities.find((c) => c.id === play.endpoint),
    [play.endpoint, snap],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId) return;
    void fetch("/api/noro-data/billing/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (json?.account) setSnap(json);
        if (json?.ok === false) setError(json.code ?? "Payment confirm failed");
      })
      .catch(() => setError("Payment confirm failed"));
  }, []);

  if (!snap) {
    return (
      <div className="mx-auto max-w-lg px-5 py-20">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Customer console · sandbox
        </p>
        <h1 className="mt-2 font-display text-4xl text-white">Get a sandbox key</h1>
        <p className="mt-3 text-[14px] text-[#9b98a8]">
          No sales call. Email only. After signup you get one <code className="text-white">noro_</code> key
          (shown once), a playground, usage, and 500 free developer-beta credits. This is not a paid
          product yet — billing is a design, not a charge.
        </p>
        <form
          className="mt-8 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "signup", email });
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-xl border border-white/[0.1] bg-[#0e1118] px-4 py-3 text-sm text-white outline-none focus:border-violet-400"
          />
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="mkt-grad-btn w-full rounded-full py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Create sandbox account
          </button>
        </form>
        <p className="mt-6 text-[12px] text-[#6b7280]">
          Internal operators:{" "}
          <Link href="/internal/data" className="text-violet-300">
            /internal/data
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
            Customer console · never shows provider internals
          </p>
          <h1 className="font-display text-[36px] text-white">NORO Data</h1>
          <p className="text-[13px] text-[#9b98a8]">
            {snap.account.email} · {snap.account.plan} · {snap.account.creditBalance} credits
          </p>
        </div>
        <div className="flex gap-3 text-[13px]">
          <Link href="/data/docs" className="text-[#9b98a8] hover:text-white">
            Docs
          </Link>
          <button
            type="button"
            className="text-[#9b98a8] hover:text-white"
            onClick={() => void post({ action: "signout" }).then(() => setSnap(null))}
          >
            Sign out
          </button>
        </div>
      </header>

      {snap.nearCeiling ? (
        <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-[13px] text-amber-100">
          You are near the free-credit ceiling. Upgrade packs are designed and visible — they do
          not charge a card in this sandbox cycle. Willingness-to-pay, not signups, is the demand
          signal.
        </div>
      ) : null}

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1.5 text-[12px] ${
              tab === t
                ? "bg-white text-black"
                : "border border-white/[0.1] text-[#9b98a8] hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Metric label="Credits" value={String(snap.account.creditBalance)} />
          <Metric label="Keys" value={String(snap.keys.filter((k) => !k.revokedAt).length)} />
          <Metric label="Calls" value={String(snap.usage.length)} />
        </div>
      ) : null}

      {tab === "Keys" ? (
        <div className="space-y-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => void post({ action: "issue_key", name: `key-${snap.keys.length + 1}` })}
            className="mkt-grad-btn rounded-full px-4 py-2 text-[13px] font-semibold text-white"
          >
            Issue key
          </button>
          {snap.keys.map((k) => (
            <div
              key={k.id}
              className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 text-[13px]"
            >
              <div className="flex items-center justify-between">
                <p className="font-medium text-white">{k.name}</p>
                {k.revokedAt ? (
                  <span className="text-rose-300">revoked</span>
                ) : (
                  <span className="flex gap-3">
                    <button
                      type="button"
                      className="text-[#9b98a8] hover:text-white"
                      onClick={() => void post({ action: "revoke_key", keyId: k.id })}
                    >
                      Revoke
                    </button>
                    <button
                      type="button"
                      className="text-[#9b98a8] hover:text-white"
                      onClick={() => void post({ action: "rotate_key", keyId: k.id })}
                    >
                      Rotate
                    </button>
                  </span>
                )}
              </div>
              <p className="mt-2 font-mono text-[12px] text-violet-200">
                {k.plaintextOnce ?? `${k.prefix}…`}
              </p>
              <p className="mt-1 text-[11px] text-[#6b7280]">
                Shown once in this sandbox store. Rotate by issuing a new key.
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {tab === "Playground" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4">
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#9b98a8]">
              Endpoint
            </label>
            <select
              className="mt-2 w-full rounded-lg border border-white/[0.1] bg-black px-3 py-2 text-sm"
              value={play.endpoint}
              onChange={(e) => {
                const next = e.target.value;
                const sample =
                  next === "fx.convert"
                    ? '{"base":"EUR","quote":"USD","amount":10}'
                    : next === "geo.lookup"
                      ? '{"ip":"1.1.1.1"}'
                      : next.startsWith("web.")
                        ? '{"url":"https://example.com"}'
                        : '{"base":"EUR"}';
                setPlay({ endpoint: next, input: sample, result: "" });
              }}
            >
              {snap.capabilities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.credits} credits
                </option>
              ))}
            </select>
            <textarea
              className="mt-3 h-40 w-full rounded-lg border border-white/[0.1] bg-black p-3 font-mono text-[12px]"
              value={play.input}
              onChange={(e) => setPlay((p) => ({ ...p, input: e.target.value }))}
            />
            <button
              type="button"
              disabled={busy || !spec}
              className="mkt-grad-btn mt-3 rounded-full px-4 py-2 text-[13px] font-semibold text-white"
              onClick={async () => {
                let input: Record<string, unknown> = {};
                try {
                  input = JSON.parse(play.input) as Record<string, unknown>;
                } catch {
                  setPlay((p) => ({ ...p, result: "Invalid JSON" }));
                  return;
                }
                const res = await fetch("/api/noro-data/console", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    action: "playground",
                    category: spec?.category,
                    endpointAction: spec?.action,
                    input,
                  }),
                });
                const json = await res.json();
                setSnap(json);
                setPlay((p) => ({ ...p, result: JSON.stringify(json.result, null, 2) }));
              }}
            >
              Run call
            </button>
          </div>
          <pre className="overflow-auto rounded-2xl border border-white/[0.08] bg-black p-4 font-mono text-[12px] text-emerald-200">
            {play.result || "// response appears here"}
          </pre>
        </div>
      ) : null}

      {tab === "Usage" ? (
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase tracking-[0.12em] text-[#9b98a8]">
            <tr>
              <th className="py-2">When</th>
              <th>Endpoint</th>
              <th>Status</th>
              <th>Credits</th>
            </tr>
          </thead>
          <tbody>
            {snap.usage.map((u) => (
              <tr key={u.id} className="border-t border-white/[0.06]">
                <td className="py-2 text-[#9b98a8]">{u.createdAt.slice(11, 19)}</td>
                <td>{u.endpoint}</td>
                <td>{u.cacheHit ? "cached" : u.status}</td>
                <td>{u.credits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {tab === "Billing" ? (
        <div className="space-y-4">
          <p className="text-[13px] text-[#9b98a8]">
            {snap.billing?.notice ?? "TEST MODE — Stripe test keys only."} Prepaid credits.
            Live charges are refused.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {snap.packs.map((p) => (
              <div key={p.id} className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5">
                <p className="text-[12px] uppercase tracking-[0.14em] text-[#9b98a8]">{p.id}</p>
                <p className="mt-2 font-display text-3xl text-white">{p.credits.toLocaleString()} cr</p>
                <p className="text-[13px] text-[#9b98a8]">${p.priceUsd} · prepaid TEST pack</p>
                <button
                  type="button"
                  disabled={busy || snap.billing?.configured === false}
                  className="mkt-grad-btn mt-4 w-full rounded-full py-2 text-[13px] font-semibold text-white disabled:opacity-40"
                  onClick={async () => {
                    const res = await fetch("/api/noro-data/billing/checkout", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ packId: p.id }),
                    });
                    const json = (await res.json()) as { ok?: boolean; url?: string; error?: string; code?: string };
                    if (json.ok && json.url) {
                      window.location.href = json.url;
                      return;
                    }
                    setError(json.code ?? json.error ?? "Checkout unavailable");
                  }}
                >
                  {snap.billing?.configured ? "TEST checkout" : "Stripe TEST not configured"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "Support" ? (
        <SupportForm
          tickets={snap.tickets}
          busy={busy}
          onSubmit={(subject, body) => void post({ action: "support", subject, body })}
        />
      ) : null}

      {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-stone-950/70 p-4 ring-1 ring-white/[0.06]">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-500">{label}</p>
      <p className="mt-2 font-display text-[28px] text-stone-50">{value}</p>
    </div>
  );
}

function SupportForm({
  tickets,
  busy,
  onSubmit,
}: {
  tickets: Snap["tickets"];
  busy: boolean;
  onSubmit: (subject: string, body: string) => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(subject, body);
          setSubject("");
          setBody("");
        }}
      >
        <input
          className="w-full rounded-xl border border-white/[0.1] bg-[#0e1118] px-4 py-3 text-sm"
          placeholder="Subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          required
        />
        <textarea
          className="h-32 w-full rounded-xl border border-white/[0.1] bg-[#0e1118] px-4 py-3 text-sm"
          placeholder="What broke, what you expected, endpoint + request id if you have one."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="mkt-grad-btn rounded-full px-4 py-2 text-[13px] font-semibold text-white"
        >
          Send to support
        </button>
      </form>
      <div className="space-y-3">
        {tickets.map((t) => (
          <div key={t.id} className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 text-[13px]">
            <p className="font-medium text-white">{t.subject}</p>
            <p className="mt-1 text-[#9b98a8]">{t.body}</p>
            {t.reply ? <p className="mt-2 text-emerald-300">Reply: {t.reply}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
