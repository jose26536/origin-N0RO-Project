"use client";

import { useEffect, useState, useTransition } from "react";
import type { VerifiedField, VerifiedProfile, VerifyCandidate } from "@/lib/noro-data/verify/types";
import {
  VERIFY_FREE_LIMIT,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify/types";
import { AiAnalysisPanel, type AiResult } from "@/components/noro-data/NoroAi";
import { AiNativeWorkflow } from "@/components/noro-data/AiNativeWorkflow";
import { noroConsole } from "@/components/noro-data/session";

type Quota = { used: number; remaining: number; paywall: boolean; kind?: string };

type Entitlement =
  | { kind: "free" | "trial" | "locked"; used: number; remaining: number; paywall: boolean }
  | { kind: "paid"; remaining: number; periodEnd?: string | null };

type ApiOk =
  | { ok: true; kind: "profile"; profile: VerifiedProfile; quota: Quota; requestId?: string; cacheHit?: boolean }
  | {
      ok: true;
      kind: "ambiguous";
      query: string;
      candidates: VerifyCandidate[];
      retrievedAt: string;
      note?: string;
      quota: Quota;
      requestId?: string;
    };

type ApiErr = {
  ok: false;
  code: string;
  message: string;
  quota?: Quota;
  priceMonthlyUsd?: number;
  requestId?: string;
};

function statusTone(status: string): string {
  switch (status) {
    case "OFFICIAL_SOURCE":
    case "CROSS_VERIFIED":
      return "text-emerald-200 bg-emerald-500/15 border-emerald-400/40";
    case "SINGLE_SOURCE":
      return "text-sky-200 bg-sky-500/15 border-sky-400/40";
    case "CONFLICTING":
    case "AMBIGUOUS":
      return "text-amber-100 bg-amber-500/15 border-amber-400/40";
    case "REPORTED_NOT_PROVEN":
      return "text-orange-100 bg-orange-500/15 border-orange-400/35";
    case "NOT_FOUND":
    case "STALE":
      return "text-stone-200 bg-white/8 border-white/18";
    default:
      return "text-stone-300 bg-white/5 border-white/10";
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case "OFFICIAL_SOURCE":
      return "Official source";
    case "CROSS_VERIFIED":
      return "Cross-verified";
    case "SINGLE_SOURCE":
      return "Single source";
    case "CONFLICTING":
      return "Conflicting";
    case "AMBIGUOUS":
      return "Ambiguous";
    case "REPORTED_NOT_PROVEN":
      return "Reported · not proven";
    case "NOT_FOUND":
      return "Not found";
    case "STALE":
      return "Stale";
    default:
      return status;
  }
}

function displayValue(field: VerifiedField): string {
  if (field.value === null || field.value === undefined || field.value === "") {
    if (field.status === "NOT_FOUND") return "Not found";
    if (field.status === "REPORTED_NOT_PROVEN") return "Not proven";
    return "—";
  }
  return String(field.value);
}

function StatusBadge({ status, large }: { status: string; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border font-mono tracking-wide ${statusTone(status)} ${
        large ? "px-2.5 py-1 text-xs sm:text-sm" : "px-1.5 py-0.5 text-[10px]"
      }`}
    >
      {large ? statusLabel(status) : status}
    </span>
  );
}

function FieldRow({ label, field }: { label: string; field: VerifiedField }) {
  const empty = field.value === null || field.value === undefined || field.value === "";
  return (
    <div className="grid gap-2 border-b border-white/8 py-3.5 last:border-0 sm:grid-cols-[minmax(0,11rem)_1fr]">
      <div className="text-xs uppercase tracking-[0.14em] text-stone-500">{label}</div>
      <div className="min-w-0 space-y-2">
        <div className={`break-words ${empty ? "font-medium text-stone-400" : "font-medium text-stone-50"}`}>
          {displayValue(field)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
          <StatusBadge status={field.status} />
          <span className="font-medium text-stone-300">{field.source}</span>
          <span aria-hidden>·</span>
          <time dateTime={field.retrievedAt}>{new Date(field.retrievedAt).toISOString().replace("T", " ").replace(".000Z", " UTC")}</time>
          {field.sourceUrl ? (
            <>
              <span aria-hidden>·</span>
              <a
                className="text-sky-300 underline-offset-2 hover:underline"
                href={field.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open source
              </a>
            </>
          ) : null}
        </div>
        {field.note ? <p className="text-sm leading-relaxed text-stone-400">{field.note}</p> : null}
      </div>
    </div>
  );
}

function VerifyAnalysis({ profile }: { profile: VerifiedProfile }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [ask, setAsk] = useState<AiResult | null>(null);
  const lei = profile.fields.lei.value ? String(profile.fields.lei.value) : undefined;
  const intelligenceHref = `/data/intelligence?q=${encodeURIComponent(`What evidence do you have about ${profile.fields.legalName.value ?? profile.query}?`)}`;

  async function analyze() {
    setBusy(true);
    setError(null);
    const json = await noroConsole({
      action: "verify_analysis",
      ...(lei ? { lei } : { query: profile.query }),
    });
    setBusy(false);
    if (!json.ok) {
      setError({ message: String(json.error ?? "Analysis unavailable"), code: json.code });
      return;
    }
    const payload = json.result as { ask?: AiResult } | undefined;
    setAsk(payload?.ask ?? null);
  }

  return (
    <div className="mt-4 space-y-3 border-t border-white/8 pt-4">
      <p className="text-sm text-stone-400">
        Registry facts above are deterministic from official sources. NORO AI analysis is optional and cites only stored evidence — not a rewrite of the registry check.
      </p>
      <p className="text-xs text-stone-500">Uses 1 Intelligence ask, charged only when an AI analysis is produced.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void analyze()}
        className="rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-2 text-sm font-medium text-violet-100 transition enabled:hover:bg-violet-500/25 disabled:opacity-50"
      >
        {busy ? "Analyzing…" : "Analyze with NORO AI"}
      </button>
      {error ? (
        <p className="text-sm text-rose-200" role="alert">
          {error.message}
          {error.code === "no_session" || error.code === "unauthorized" ? (
            <>
              {" "}
              <a href="/auth?next=/verify" className="text-sky-300 underline-offset-2 hover:underline">Sign in</a>
            </>
          ) : null}
          {error.code === "intelligence_plan_required" ? (
            <>
              {" "}
              <a href="/data/billing?product=intelligence#intelligence" className="text-violet-300 underline-offset-2 hover:underline">
                Start Intelligence trial or manage billing
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {ask?.summary ? (
        <div className="rounded-lg border border-white/10 bg-black/25 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Evidence summary · not AI-written</p>
          <p className="mt-2 text-sm leading-relaxed text-stone-200">{ask.summary}</p>
        </div>
      ) : null}
      {ask?.analysis ? <AiAnalysisPanel analysis={ask.analysis} facts={ask.evidenceFacts} /> : null}
      <p>
        <a href={intelligenceHref} className="text-violet-300 hover:text-violet-200">Open in Intelligence →</a>
      </p>
    </div>
  );
}

function ProfileCard({
  profile,
  caption,
  requestId,
  cacheHit,
}: {
  profile: VerifiedProfile;
  caption?: string;
  requestId?: string | null;
  cacheHit?: boolean;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d12]/95 shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
      <header className="space-y-3 border-b border-white/8 px-5 py-5 sm:px-6">
        {caption ? <p className="text-xs uppercase tracking-[0.16em] text-sky-300/90">{caption}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={profile.verificationStatus} large />
          <span className="text-xs text-stone-500">matched by {profile.matchedBy}</span>
        </div>
        <h2 className="font-[family-name:var(--font-outfit)] text-3xl leading-tight text-stone-50 sm:text-4xl">
          {profile.fields.legalName.value ?? profile.query}
        </h2>
        <p className="text-sm text-stone-400">
          Sources checked:{" "}
          <span className="text-stone-200">{profile.sourcesUsed.join(" · ")}</span>
          <span className="mx-2 text-stone-600">·</span>
          <time dateTime={profile.retrievedAt}>{new Date(profile.retrievedAt).toISOString().replace("T", " ").replace(".000Z", " UTC")}</time>
          {cacheHit ? (
            <>
              <span className="mx-2 text-stone-600">·</span>
              <span className="text-stone-500">cached</span>
            </>
          ) : null}
        </p>
      </header>
      <div className="px-5 py-2 sm:px-6">
        <FieldRow label="Legal name" field={profile.fields.legalName} />
        <FieldRow label="LEI" field={profile.fields.lei} />
        <FieldRow label="Entity status" field={profile.fields.entityStatus} />
        <FieldRow label="Registration" field={profile.fields.registrationStatus} />
        <FieldRow label="Jurisdiction" field={profile.fields.jurisdiction} />
        <FieldRow label="Registered address" field={profile.fields.registeredAddress} />
        <FieldRow label="Headquarters" field={profile.fields.headquartersAddress} />
        <FieldRow label="Reg. authority" field={profile.fields.registrationAuthority} />
        <FieldRow label="Reg. number" field={profile.fields.registrationNumber} />
        <FieldRow label="Legal form" field={profile.fields.legalForm} />
        <FieldRow label="Parent LEI" field={profile.fields.parentLei} />
        <FieldRow label="Ultimate parent" field={profile.fields.ultimateParentLei} />
        <FieldRow label="SEC CIK" field={profile.fields.secCik} />
        <FieldRow label="SEC ticker" field={profile.fields.secTicker} />
      </div>
      <footer className="space-y-1 border-t border-white/8 px-5 py-4 text-sm text-stone-400 sm:px-6">
        <p>{profile.disclaimer}</p>
        <VerifyAnalysis profile={profile} />
        {requestId ? <p className="font-mono text-[11px] text-stone-600">request-id {requestId}</p> : null}
      </footer>
    </article>
  );
}

export default function VerifyDemo({
  exampleProfile,
}: {
  exampleProfile?: VerifiedProfile | null;
}) {
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [profile, setProfile] = useState<VerifiedProfile | null>(null);
  const [candidates, setCandidates] = useState<VerifyCandidate[] | null>(null);
  const [altCandidates, setAltCandidates] = useState<VerifyCandidate[] | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    void fetch("/api/v1/verify")
      .then((r) => r.json())
      .then((data: { quota?: Quota; entitlement?: Entitlement }) => {
        if (data.quota) setQuota(data.quota);
        if (data.entitlement) setEntitlement(data.entitlement);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const exampleQuery = params.get("company");
    if (exampleQuery) setQuery(exampleQuery.slice(0, 200));
    const billing = params.get("billing");
    if (billing === "success") {
      setNotice("Confirming checkout…");
      const sessionId = params.get("session_id");
      void fetch("/api/noro-data/billing/confirm", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId }),
      }).then(async (response) => {
        const result = await response.json() as { ok?: boolean };
        if (!response.ok || !result.ok) throw new Error("confirmation_failed");
        setNotice("Checkout confirmed.");
        return fetch("/api/v1/verify");
      })
        .then((r) => r.json())
        .then((data: { quota?: Quota; entitlement?: Entitlement }) => {
          if (data.quota) setQuota(data.quota);
          if (data.entitlement) setEntitlement(data.entitlement);
        })
        .catch(() => setError("Checkout confirmation is pending. Sign in and retry; your allowance will update after Stripe verifies your card and subscription."));
    } else if (billing === "cancel") {
      setNotice("Checkout canceled — you can upgrade anytime from pricing.");
    }
  }, []);

  function run(body: { query?: string; lei?: string }) {
    setError(null);
    setNotice(null);
    setCandidates(null);
    setAltCandidates(null);
    setPaywall(false);
    setHasSearched(true);
    startTransition(async () => {
      try {
        const res = await fetch("/api/v1/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as ApiOk | ApiErr;
        if (data.quota) {
          setQuota(data.quota);
          if (data.quota.kind === "paid") {
            setEntitlement({ kind: "paid", remaining: data.quota.remaining });
          }
        }
        if ("requestId" in data && data.requestId) setRequestId(data.requestId);
        if (!data.ok) {
          if (data.code === "paywall") setPaywall(true);
          setProfile(null);
          setError(data.message);
          return;
        }
        if (data.kind === "ambiguous") {
          setProfile(null);
          setCandidates(data.candidates);
          setCacheHit(false);
          return;
        }
        setCandidates(null);
        setProfile(data.profile);
        setAltCandidates(data.profile.candidates?.length ? data.profile.candidates : null);
        setCacheHit(Boolean(data.cacheHit));
      } catch {
        setError("Network error — try again in a moment.");
      }
    });
  }

  const showExample = !hasSearched && !profile && !candidates && !error && !paywall && exampleProfile;
  const paid = entitlement?.kind === "paid";

  return (
    <div className="space-y-6">
      <AiNativeWorkflow product="verify" />
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!query.trim()) return;
          run({ query: query.trim() });
        }}
      >
        <label className="sr-only" htmlFor="verify-query">
          Company name or domain
        </label>
        <input
          id="verify-query"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Company name, domain, or LEI"
          className="min-h-14 flex-1 rounded-xl border border-white/12 bg-black/35 px-4 text-base text-stone-50 outline-none ring-sky-400/40 placeholder:text-stone-500 focus:ring-2"
          autoComplete="organization"
        />
        <button
          type="submit"
          disabled={pending || !query.trim()}
          className="min-h-14 rounded-xl bg-stone-50 px-6 text-sm font-semibold tracking-wide text-stone-950 transition enabled:hover:bg-white disabled:opacity-50"
        >
          {pending ? "Checking…" : "Verify company"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-3 text-sm text-stone-400">
        <span>
          $0 today · 2-day trial: {VERIFY_FREE_LIMIT} checks · Card required · Then ${VERIFY_PAID_MONTHLY_USD} every month automatically unless canceled before trial end
        </span>
        {paid ? (
          <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 font-mono text-xs text-sky-100">
            Paid · {entitlement.remaining} checks left
          </span>
        ) : quota ? (
          <span className="rounded-full border border-white/10 px-2.5 py-1 font-mono text-xs text-stone-300">
            {quota.remaining} checks left
          </span>
        ) : null}
      </div>

      {notice ? (
        <div className="rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-3 text-sm text-sky-50" role="status">
          {notice}
        </div>
      ) : null}

      {pending ? (
        <div
          className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-sky-400" aria-hidden />
            <p className="text-sm text-stone-300">Checking official registries…</p>
          </div>
          <div className="mt-5 space-y-3">
            <div className="h-3 w-2/3 animate-pulse rounded bg-white/8" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-white/6" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-white/5" />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100" role="alert">
          {error}
          {requestId ? <p className="mt-2 font-mono text-[11px] text-rose-200/60">request-id {requestId}</p> : null}
        </div>
      ) : null}

      {paywall ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-4 text-sm text-amber-50">
          <p className="font-medium">A Verify trial or active subscription with remaining allowance is required.</p>
          <p className="mt-1 text-amber-100/80">
            NORO Verify is ${VERIFY_PAID_MONTHLY_USD}/month for {VERIFY_PAID_CHECKS} checks per billing period.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="/data/billing?product=verify#verify" className="inline-flex rounded-lg bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-950">Start free trial / Manage billing</a>
            <a href="#pricing" className="inline-flex rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-amber-50">
              See pricing
            </a>
          </div>
        </div>
      ) : null}

      {candidates?.length ? (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/8 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="AMBIGUOUS" large />
            <p className="text-sm text-amber-50">Several official records match — pick one. NORO will not guess.</p>
          </div>
          <ul className="mt-4 space-y-2">
            {candidates.map((c) => (
              <li key={c.lei}>
                <button
                  type="button"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-left transition hover:border-white/25"
                  onClick={() => run({ lei: c.lei, query })}
                >
                  <div className="font-medium text-stone-50">{c.legalName}</div>
                  <div className="mt-1 font-mono text-xs text-stone-400">
                    {c.lei} · {c.jurisdiction ?? "—"} · {c.entityStatus ?? "—"} · score {c.score}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {profile ? (
        <div className="space-y-4">
          <ProfileCard profile={profile} requestId={requestId} cacheHit={cacheHit} />
          {altCandidates?.length ? (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4">
              <p className="text-sm text-amber-100">
                Other close GLEIF matches — switch if this isn&apos;t the right entity:
              </p>
              <ul className="mt-3 space-y-2">
                {altCandidates
                  .filter((c) => c.lei !== profile.fields.lei.value)
                  .map((c) => (
                    <li key={c.lei}>
                      <button
                        type="button"
                        className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-left transition hover:border-white/25"
                        onClick={() => run({ lei: c.lei, query: query || profile.query })}
                      >
                        <div className="font-medium text-stone-50">{c.legalName}</div>
                        <div className="mt-1 font-mono text-xs text-stone-400">
                          {c.lei} · {c.jurisdiction ?? "—"} · {c.entityStatus ?? "—"}
                        </div>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {showExample && exampleProfile ? (
        <div className="space-y-3">
          <p className="text-sm text-stone-400">
            Example from a live GLEIF + SEC check — try your own company above.
          </p>
          <ProfileCard
            profile={exampleProfile}
            caption="Live example · not a mock"
          />
        </div>
      ) : null}

      {!pending && !hasSearched && !showExample ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-5 py-8 text-center">
          <p className="font-[family-name:var(--font-outfit)] text-2xl text-stone-200">
            Enter a company name to verify
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
            Results show legal identity with source and retrieval date on every field — including honest
            not-found and not-proven states.
          </p>
        </div>
      ) : null}
    </div>
  );
}
