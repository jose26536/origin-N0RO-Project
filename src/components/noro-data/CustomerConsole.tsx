"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { CapabilitySpec } from "@/lib/noro-data/types";
import { PlaygroundPanel } from "@/components/noro-data/PlaygroundPanel";
import {
  NdAlert,
  NdButton,
  NdCard,
  NdCode,
  NdDialog,
  NdEmpty,
  NdInput,
  NdMetric,
  NdTabs,
} from "@/components/noro-data/ui";

type Snap = {
  account: {
    id: string;
    email: string;
    plan: string;
    planLabel?: string;
    creditBalance: number;
    paidCentsLifetime: number;
  };
  keys: Array<{
    id: string;
    name: string;
    prefix: string;
    revokedAt: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    plaintextOnce: string | null;
  }>;
  usage: Array<{
    id: string;
    endpoint: string;
    status: string;
    credits: number;
    cacheHit: boolean;
    origin?: string;
    errorCode?: string;
    createdAt: string;
    latencyMs?: number;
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
  hasPassword?: boolean;
  activated?: boolean;
  stats?: {
    requests: number;
    errors: number;
    creditsUsed: number;
    creditsRemaining: number;
    origins: Record<string, number>;
  };
  capabilities: CapabilitySpec[];
  packs: ReadonlyArray<{ id: string; credits: number; priceUsd: number }>;
  billing?: { mode: string; configured: boolean; notice: string; blocked: string | null };
};

const TABS = [
  "Overview",
  "Search",
  "Trends",
  "Entities",
  "Companies",
  "People",
  "Leads",
  "Topics",
  "Watchlists",
  "Changes",
  "Keys",
  "Playground",
  "Usage",
  "Billing",
] as const;

export function CustomerConsole({ initial }: { initial: Snap | null }) {
  const [mode, setMode] = useState<"signin" | "signup">(() => {
    if (typeof window === "undefined") return "signup";
    return new URLSearchParams(window.location.search).has("session_id") ? "signin" : "signup";
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [snap, setSnap] = useState<Snap | null>(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<null | { type: "revoke" | "rotate"; keyId: string }>(null);
  const [paidReturn] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).has("session_id");
  });
  const [intel, setIntel] = useState("");
  const [intelQuery, setIntelQuery] = useState("EUR");

  async function runIntel(resource: string, input: Record<string, unknown> = {}, method = "GET", id?: string) {
    const json = await post({ action: "intel", resource, input, method, id });
    const payload = (json as { result?: unknown } | undefined)?.result ?? json;
    setIntel(JSON.stringify(payload, null, 2));
  }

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
        return json;
      }
      setSnap(json);
      return json;
    } finally {
      setBusy(false);
    }
  }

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
        if (json?.account && json?.ok !== false) setSnap(json);
        if (json?.ok === false && json.code !== "no_session") {
          setError(
            json.code === "account_mismatch"
              ? "Payment is on a different account. Sign in with the email that started checkout."
              : (json.code ?? "Payment confirm failed"),
          );
        }
      })
      .catch(() => setError("Payment confirm failed"));
  }, []);

  const activeKey = snap?.keys.find((k) => !k.revokedAt);
  const sampleKey = activeKey?.plaintextOnce ?? "noro_YOUR_KEY";
  const curl = `curl -sS https://n0ro.com/api/v1/noro-data/fx/latest \\\n  -H "Authorization: Bearer ${sampleKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"base":"EUR"}'`;

  const firstKey = useMemo(
    () => snap?.keys.find((k) => k.plaintextOnce && !k.revokedAt) ?? null,
    [snap],
  );

  if (!snap) {
    return (
      <div className="mx-auto max-w-md px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">Console</p>
        <h1 className="mt-2 font-display text-4xl text-white">
          {mode === "signup" ? "Create your NORO Data account" : "Sign in"}
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[#9b98a8]">
          Email and password. You get 500 developer credits and one{" "}
          <code className="text-white">noro_</code> key, shown once.
        </p>
        {paidReturn ? (
          <div className="mt-4">
            <NdAlert tone="info">
              Stripe TEST payment completed. Sign in with the same account that
              started checkout to see prepaid credits. Webhook grant is
              independent of this tab.
            </NdAlert>
          </div>
        ) : null}
        <div className="mt-6 flex gap-2 text-[13px]">
          <button
            type="button"
            className={mode === "signup" ? "text-white" : "text-[#6b7280]"}
            onClick={() => setMode("signup")}
          >
            Create account
          </button>
          <span className="text-[#6b7280]">/</span>
          <button
            type="button"
            className={mode === "signin" ? "text-white" : "text-[#6b7280]"}
            onClick={() => setMode("signin")}
          >
            Sign in
          </button>
        </div>
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: mode, email, password });
          }}
        >
          <NdInput
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
          <NdInput
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
          />
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <NdButton type="submit" disabled={busy} className="w-full">
            {mode === "signup" ? "Create account" : "Sign in"}
          </NdButton>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
            {snap.account.planLabel ?? "Developer"} · {snap.account.email}
          </p>
          <h1 className="font-display text-[36px] text-white">Console</h1>
        </div>
        <NdButton
          type="button"
          variant="ghost"
          onClick={() => void post({ action: "signout" }).then(() => setSnap(null))}
        >
          Sign out
        </NdButton>
      </header>

      {!snap.hasPassword ? (
        <div className="mb-6">
          <NdAlert tone="warn">
            Set a password so you can sign back in on another device. Email-only
            sessions are no longer enough.
          </NdAlert>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const next = (form.elements.namedItem("new-password") as HTMLInputElement)
                ?.value;
              if (next) void post({ action: "set_password", password: next });
            }}
          >
            <NdInput
              name="new-password"
              type="password"
              minLength={8}
              autoComplete="new-password"
              placeholder="New password (8+ characters)"
              className="max-w-sm"
            />
            <NdButton type="submit" disabled={busy}>
              Save password
            </NdButton>
          </form>
        </div>
      ) : null}

      {snap.nearCeiling ? (
        <div className="mb-6">
          <NdAlert tone="warn">
            Credits are low. Open Billing to add a prepaid TEST pack. Live charges are refused.
          </NdAlert>
        </div>
      ) : null}

      <NdTabs tabs={TABS} value={tab} onChange={(t) => setTab(t as (typeof TABS)[number])} />

      {tab === "Overview" ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-4">
            <NdMetric label="Credits" value={String(snap.account.creditBalance)} />
            <NdMetric label="Used" value={String(snap.stats?.creditsUsed ?? 0)} />
            <NdMetric label="Requests" value={String(snap.stats?.requests ?? 0)} />
            <NdMetric label="Errors" value={String(snap.stats?.errors ?? 0)} />
          </div>
          <NdCard>
            <h2 className="text-[15px] font-semibold">First request</h2>
            <p className="mt-1 text-[13px] text-[#9b98a8]">
              Copy the key (shown once), then run FX latest. A 200 with{" "}
              <code>meta.origin</code> is the activation milestone.
            </p>
            {firstKey?.plaintextOnce ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <code className="rounded-md bg-black px-3 py-2 font-mono text-[12px] text-emerald-200">
                  {firstKey.plaintextOnce}
                </code>
                <NdButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(firstKey.plaintextOnce!);
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy key"}
                </NdButton>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[#6b7280]">
                The secret is shown only at creation. Rotate the key to mint a new one.
              </p>
            )}
            <div className="mt-4">
              <NdCode>{curl}</NdCode>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <NdButton
                type="button"
                onClick={() => {
                  setTab("Playground");
                }}
              >
                Run in playground
              </NdButton>
              <Link href="/data/docs" className="rounded-lg px-3 py-2 text-[13px] text-[#9b98a8] hover:text-white">
                Docs
              </Link>
            </div>
          </NdCard>
          <NdCard>
            <h2 className="text-[15px] font-semibold">Origins</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-5">
              {Object.entries(snap.stats?.origins ?? {}).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-black/40 px-3 py-2">
                  <p className="text-[11px] text-[#6b7280]">{k}</p>
                  <p className="text-white">{v}</p>
                </div>
              ))}
            </div>
          </NdCard>
        </div>
      ) : null}

      {tab === "Search" ||
      tab === "Trends" ||
      tab === "Entities" ||
      tab === "Companies" ||
      tab === "People" ||
      tab === "Leads" ||
      tab === "Topics" ||
      tab === "Watchlists" ||
      tab === "Changes" ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <NdCard>
            <h2 className="text-[15px] font-semibold">{tab}</h2>
            <p className="mt-1 text-[13px] text-[#9b98a8]">
              Same intelligence APIs as <code>Bearer noro_…</code>. Store-first. Paid collect is
              reserved from your prepaid balance before any provider call.
            </p>
            {tab === "Search" ||
            tab === "Entities" ||
            tab === "Companies" ||
            tab === "People" ||
            tab === "Leads" ||
            tab === "Topics" ? (
              <NdInput
                className="mt-3"
                value={intelQuery}
                onChange={(e) => setIntelQuery(e.target.value)}
                placeholder="EUR or OpenAI or SP.POP.TOTL"
              />
            ) : null}
            <NdButton
              className="mt-3"
              type="button"
              disabled={busy}
              onClick={() => {
                if (tab === "Search") void runIntel("search", { query: intelQuery });
                if (tab === "Trends") void runIntel("trends", { topic: "fx_pair" });
                if (tab === "Entities") void runIntel("entities", { q: intelQuery });
                if (tab === "Companies") {
                  const q = intelQuery || "ecb.europa.eu";
                  if (q.includes(".")) void runIntel("companies", { domain: q }, "GET", q);
                  else void runIntel("companies", { q }, "GET", "search");
                }
                if (tab === "People") void runIntel("people", { q: intelQuery || "Satya Nadella" }, "GET", "search");
                if (tab === "Leads") void runIntel("leads", { q: intelQuery || "OpenAI" }, "GET", "search");
                if (tab === "Topics") void runIntel("topics", { topic: intelQuery || "foreign-exchange" });
                if (tab === "Watchlists")
                  void runIntel("watchlists", { name: "core", targets: [{ key: "fxpair:EUR/USD", type: "fx_pair" }] }, "POST");
                if (tab === "Changes") void runIntel("changes", {});
              }}
            >
              Run {tab.toLowerCase()}
            </NdButton>
          </NdCard>
          <pre className="max-h-[480px] overflow-auto rounded-2xl border border-white/[0.08] bg-black p-4 font-mono text-[11px] text-emerald-200">
            {intel || "// intelligence response"}
          </pre>
        </div>
      ) : null}

      {tab === "Keys" ? (
        <div className="mt-6 space-y-4">
          <NdAlert tone="info">
            The plaintext key is shown once. NORO stores only a SHA-256 hash. Never commit it.
            Rotate if it leaked. Revoke to invalidate immediately.
          </NdAlert>
          <NdButton type="button" onClick={() => void post({ action: "issue_key", name: "key" })}>
            Issue key
          </NdButton>
          {snap.keys.length === 0 ? (
            <NdEmpty title="No keys" body="Issue a key to call the API." />
          ) : (
            snap.keys.map((k) => (
              <NdCard key={k.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-medium text-white">{k.name}</p>
                  <p className="mt-1 font-mono text-[12px] text-violet-200">
                    {k.plaintextOnce ?? `${k.prefix}…`}
                  </p>
                  <p className="mt-2 text-[12px] text-[#6b7280]">
                    {k.revokedAt
                      ? `Revoked ${k.revokedAt}`
                      : `Created ${k.createdAt.slice(0, 10)} · last used ${k.lastUsedAt ? k.lastUsedAt.slice(0, 16).replace("T", " ") : "never"}`}
                  </p>
                </div>
                {!k.revokedAt ? (
                  <div className="flex gap-2">
                    {k.plaintextOnce ? (
                      <NdButton
                        type="button"
                        variant="secondary"
                        onClick={() => void navigator.clipboard.writeText(k.plaintextOnce!)}
                      >
                        Copy
                      </NdButton>
                    ) : null}
                    <NdButton type="button" variant="secondary" onClick={() => setDialog({ type: "rotate", keyId: k.id })}>
                      Rotate
                    </NdButton>
                    <NdButton type="button" variant="danger" onClick={() => setDialog({ type: "revoke", keyId: k.id })}>
                      Revoke
                    </NdButton>
                  </div>
                ) : null}
              </NdCard>
            ))
          )}
        </div>
      ) : null}

      {tab === "Playground" ? (
        <div className="mt-6">
          <PlaygroundPanel
            capabilities={snap.capabilities}
            busy={busy}
            onRun={async (opts) => {
              const json = await post({ action: "playground", ...opts });
              const failed = !json || (json as { ok?: boolean }).ok === false;
              return {
                status: failed ? 400 : 200,
                result:
                  ((json as { result?: Record<string, unknown> }).result ??
                    json) as Record<string, unknown>,
              };
            }}
          />
        </div>
      ) : null}

      {tab === "Usage" ? (
        <div className="mt-6">
          {snap.usage.length === 0 ? (
            <NdEmpty title="No usage yet" body="Run fx.latest from the playground to activate this account." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
                  <tr>
                    <th className="py-2 pr-4">When</th>
                    <th className="py-2 pr-4">Endpoint</th>
                    <th className="py-2 pr-4">Origin</th>
                    <th className="py-2">Credits</th>
                  </tr>
                </thead>
                <tbody>
                  {snap.usage.map((u) => (
                    <tr key={u.id} className="border-t border-white/[0.06]">
                      <td className="py-2 pr-4 text-[#9b98a8]">{u.createdAt.slice(11, 19)}</td>
                      <td className="py-2 pr-4">{u.endpoint}</td>
                      <td className="py-2 pr-4">{u.origin ?? (u.cacheHit ? "STORE_HIT" : u.status)}</td>
                      <td className="py-2">{u.credits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "Billing" ? (
        <div className="mt-6 space-y-4">
          <NdMetric
            label="Balance"
            value={`${snap.account.creditBalance.toLocaleString()} credits`}
            hint="Prepaid. No subscription. Store hits still consume credits."
          />
          <p className="text-[13px] text-[#9b98a8]">
            {snap.billing?.notice ?? "TEST MODE — Stripe test keys only."} Packs below are
            list prices (assumption). Unused credits are not refunded.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {snap.packs.map((p) => (
              <NdCard key={p.id}>
                <p className="text-[12px] uppercase tracking-[0.14em] text-[#9b98a8]">
                  Prepaid pack
                </p>
                <p className="mt-2 font-display text-3xl text-white">{p.credits.toLocaleString()}</p>
                <p className="text-[13px] text-[#9b98a8]">${p.priceUsd} USD</p>
                <NdButton
                  type="button"
                  className="mt-4 w-full"
                  disabled={busy || snap.billing?.configured === false}
                  onClick={async () => {
                    const res = await fetch("/api/noro-data/billing/checkout", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ packId: p.id }),
                    });
                    const json = (await res.json()) as { ok?: boolean; url?: string; code?: string };
                    if (json.ok && json.url) {
                      window.location.href = json.url;
                      return;
                    }
                    setError(json.code ?? "Checkout unavailable");
                  }}
                >
                  {snap.billing?.configured ? "TEST checkout" : "Stripe TEST not configured"}
                </NdButton>
              </NdCard>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}

      <NdDialog
        open={Boolean(dialog)}
        title={dialog?.type === "revoke" ? "Revoke this key?" : "Rotate this key?"}
        body={
          dialog?.type === "revoke"
            ? "Calls with this secret will fail immediately. This cannot be undone."
            : "The current secret stops working. A new noro_ key will be shown once."
        }
        confirmLabel={dialog?.type === "revoke" ? "Revoke" : "Rotate"}
        danger={dialog?.type === "revoke"}
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (!dialog) return;
          void post({
            action: dialog.type === "revoke" ? "revoke_key" : "rotate_key",
            keyId: dialog.keyId,
          }).then(() => setDialog(null));
        }}
      />
    </div>
  );
}
