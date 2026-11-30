"use client";

import { useEffect, useState, useTransition } from "react";
import { Search } from "lucide-react";
import type { UkCompanyCandidate, VerifiedField, VerifiedProfile, VerifyCandidate } from "@/lib/noro-data/verify/types";
import {
  VERIFY_FREE_LIMIT,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify/types";
import { AiAnalysisPanel, type AiResult } from "@/components/noro-data/NoroAi";
import { OperatingBrief } from "@/components/noro-data/OperatingBrief";
import { noroConsole } from "@/components/noro-data/session";
import { FeedbackPrompt } from "@/components/noro-data/FeedbackPrompt";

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
  ukCandidates?: UkCompanyCandidate[];
  quota?: Quota;
  priceMonthlyUsd?: number;
  requestId?: string;
};

function chipForStatus(status: string): string {
  switch (status) {
    case "OFFICIAL_SOURCE":
    case "CROSS_VERIFIED":
      return "noro-chip-official";
    case "SINGLE_SOURCE":
      return "noro-chip-confirmed";
    case "CONFLICTING":
    case "AMBIGUOUS":
    case "REPORTED_NOT_PROVEN":
      return "noro-chip-ambiguous";
    case "NOT_FOUND":
    case "STALE":
      return "noro-chip-missing";
    default:
      return "noro-chip-inactive";
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case "OFFICIAL_SOURCE":
      return "Official";
    case "CROSS_VERIFIED":
      return "Confirmed";
    case "SINGLE_SOURCE":
      return "Confirmed";
    case "CONFLICTING":
      return "Conflicting";
    case "AMBIGUOUS":
      return "Ambiguous";
    case "REPORTED_NOT_PROVEN":
      return "Not proven";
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

function confidenceFromStatus(status: string): number {
  switch (status) {
    case "OFFICIAL_SOURCE":
    case "CROSS_VERIFIED":
      return 99.8;
    case "SINGLE_SOURCE":
      return 88;
    case "AMBIGUOUS":
    case "CONFLICTING":
      return 55;
    case "REPORTED_NOT_PROVEN":
      return 40;
    default:
      return 20;
  }
}

function meterClass(pct: number) {
  if (pct >= 90) return "noro-meter noro-meter-high";
  if (pct >= 70) return "noro-meter noro-meter-mid";
  return "noro-meter noro-meter-low";
}

function StatusBadge({ status, large }: { status: string; large?: boolean }) {
  return (
    <span className={`noro-chip ${chipForStatus(status)} ${large ? "h-7 px-3" : ""}`}>
      {large ? statusLabel(status) : statusLabel(status)}
    </span>
  );
}

function SourcePill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium text-[#A8AABC] ring-1 ring-[rgba(124,92,255,0.2)]">
      <span aria-hidden className="text-[#00D9FF]">
        ●
      </span>
      {label}
    </span>
  );
}

function FieldRow({ label, field }: { label: string; field: VerifiedField }) {
  const empty = field.value === null || field.value === undefined || field.value === "";
  return (
    <div className="grid gap-2 border-b border-[rgba(124,92,255,0.08)] py-3.5 last:border-0 sm:grid-cols-[minmax(0,11rem)_1fr]">
      <div className="noro-caption text-[#6E7281]">{label}</div>
      <div className="min-w-0 space-y-2">
        <div className={`break-words ${empty ? "font-medium text-[#6E7281]" : "font-medium text-white"}`}>
          {displayValue(field)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8AABC]">
          <StatusBadge status={field.status} />
          <span className="font-medium text-stone-300">{field.source}</span>
          <span aria-hidden>·</span>
          <time dateTime={field.retrievedAt}>{new Date(field.retrievedAt).toISOString().replace("T", " ").replace(".000Z", " UTC")}</time>
          {field.sourceUrl ? (
            <a
              className="text-[#00D9FF] underline-offset-2 hover:underline"
              href={field.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open source
            </a>
          ) : null}
        </div>
        {field.note ? <p className="text-sm leading-relaxed text-[#6E7281]">{field.note}</p> : null}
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
  const confidence = confidenceFromStatus(profile.verificationStatus);
  return (
    <article className="noro-card overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
      <header className="space-y-3 border-b border-[rgba(124,92,255,0.1)] px-5 py-5 sm:px-6">
        {caption ? <p className="noro-caption text-[#00D9FF]">{caption}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={profile.verificationStatus} large />
          <span className="text-xs text-[#6E7281]">matched by {profile.matchedBy}</span>
        </div>
        <h2 className="font-[family-name:var(--font-outfit)] text-3xl leading-tight text-stone-50 sm:text-4xl">
          {profile.fields.legalName.value ?? profile.query}
        </h2>
        {profile.companyId ? (
          <p className="text-sm text-[#A8AABC]">
            NORO company ID{" "}
            <span className="font-mono text-stone-100" data-testid="verify-company-id">
              {profile.companyId}
            </span>
          </p>
        ) : null}
        <p className="text-sm text-[#A8AABC]">
          Sources checked:{" "}
          <span className="text-stone-200">{profile.sourcesUsed.join(" · ")}</span>
          <span className="mx-2 text-stone-600">·</span>
          <time dateTime={profile.retrievedAt}>{new Date(profile.retrievedAt).toISOString().replace("T", " ").replace(".000Z", " UTC")}</time>
          {cacheHit ? (
            <>
              <span className="mx-2 text-[#6E7281]">·</span>
              <span className="text-[#6E7281]">cached</span>
            </>
          ) : null}
        </p>
        <div className="pt-1">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="text-[#A8AABC]">Confidence</span>
            <span className="font-semibold tabular-nums text-white">{confidence.toFixed(1)}%</span>
          </div>
          <div className={meterClass(confidence)} aria-hidden>
            <span style={{ width: `${confidence}%` }} />
          </div>
        </div>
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
      <footer className="space-y-1 border-t border-[rgba(124,92,255,0.1)] px-5 py-4 text-sm text-[#A8AABC] sm:px-6">
        <p>{profile.disclaimer}</p>
        {profile.attribution ? <p className="text-xs text-[#6E7281]">{profile.attribution}</p> : null}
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
  const [ukCandidates, setUkCandidates] = useState<UkCompanyCandidate[] | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [focused, setFocused] = useState(false);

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

  function run(body: { query?: string; lei?: string; companyNumber?: string; registry?: string }) {
    setError(null);
    setNotice(null);
    setCandidates(null);
    setAltCandidates(null);
    setUkCandidates(null);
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
          setUkCandidates(data.ukCandidates?.length ? data.ukCandidates : null);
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
        void fetch("/api/noro-data/launch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "event",
            kind: "first_action",
            product: "verify",
          }),
        }).catch(() => undefined);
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
      <OperatingBrief product="verify" />
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          const text = query.trim();
          if (!text) return;
          // A UK company number (8 digits, or 2 letters + 6 digits such as SC123456) goes straight to Companies House.
          const compact = text.replace(/\s+/g, "").toUpperCase();
          if (/^(\d{8}|[A-Z]{2}\d{6})$/.test(compact)) {
            run({ query: text, companyNumber: compact, registry: "CH" });
            return;
          }
          run({ query: text });
        }}
      >
        <label className="sr-only" htmlFor="verify-query">
          Company name or domain
        </label>
        <div className="relative w-full max-w-[600px] flex-1">
          <Search
            className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-150 ${
              focused ? "text-[#7C5CFF]" : "text-[#6E7281]"
            }`}
            aria-hidden
          />
          <input
            id="verify-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Company name, LEI, or UK company number"
            className="noro-input"
            autoComplete="organization"
          />
        </div>
        <button
          type="submit"
          disabled={pending || !query.trim()}
          className="noro-btn noro-btn-primary min-h-14 px-6"
        >
          {pending ? (
            <>
              <span className="noro-spinner" aria-hidden />
              Verifying…
            </>
          ) : (
            <>
              <Search className="h-4 w-4" aria-hidden />
              Verify
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-3 text-sm text-[#A8AABC]">
        <span>
          $0 today · 2-day trial: {VERIFY_FREE_LIMIT} checks · Card required · Then ${VERIFY_PAID_MONTHLY_USD} every month automatically unless canceled before trial end
        </span>
        {paid ? (
          <span className="noro-chip noro-chip-confirmed">Paid · {entitlement.remaining} left</span>
        ) : quota ? (
          <span className="rounded-full border border-white/10 px-2.5 py-1 font-mono text-xs text-stone-300">
            {quota.remaining} checks left
          </span>
        ) : null}
      </div>

      {notice ? (
        <div
          className="rounded-xl border border-[rgba(0,217,255,0.3)] bg-[rgba(0,217,255,0.08)] px-4 py-3 text-sm text-[#E8FBFF]"
          role="status"
        >
          {notice}
        </div>
      ) : null}

      {pending ? (
        <div className="noro-card px-5 py-8" role="status" aria-live="polite">
          <div className="flex items-center gap-3">
            <span className="noro-spinner" aria-hidden />
            <p className="text-sm text-[#A8AABC]">Checking official registries…</p>
          </div>
          <div className="mt-5 space-y-3">
            <div className="noro-skeleton h-3 w-2/3" />
            <div className="noro-skeleton h-3 w-1/2" />
            <div className="noro-skeleton h-3 w-3/5" />
          </div>
        </div>
      ) : null}

      {error ? (
        <div
          className="rounded-xl border border-[rgba(255,92,122,0.35)] bg-[rgba(255,92,122,0.1)] px-4 py-3 text-sm text-[#ffd0d8]"
          role="alert"
        >
          {error}
          {requestId ? (
            <p className="mt-2 font-mono text-[11px] text-[#ff5c7a]/70">request-id {requestId}</p>
          ) : null}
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

      {ukCandidates?.length ? (
        <div className="noro-card border-[rgba(245,185,66,0.35)] p-5" data-testid="verify-uk-candidates">
          <p className="text-sm text-[#A8AABC]">
            UK companies on Companies House with a similar name. Pick the right one. NORO will not guess.
          </p>
          <ul className="mt-4 space-y-2">
            {ukCandidates.map((c) => (
              <li key={c.companyId}>
                <button
                  type="button"
                  className="w-full rounded-xl border border-[rgba(124,92,255,0.12)] bg-[rgba(10,14,39,0.55)] px-3 py-3 text-left transition duration-300 hover:border-[rgba(124,92,255,0.45)]"
                  onClick={() => run({ query, companyNumber: c.companyNumber, registry: "CH" })}
                >
                  <div className="font-medium text-white">{c.legalName}</div>
                  <div className="mt-1 font-mono text-xs text-[#6E7281]">
                    {c.companyNumber} · {c.status ?? "—"}
                    {c.incorporatedOn ? ` · since ${c.incorporatedOn}` : ""}
                  </div>
                  {c.addressSnippet ? <div className="mt-1 text-xs text-[#6E7281]">{c.addressSnippet}</div> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {candidates?.length ? (
        <div className="noro-card border-[rgba(245,185,66,0.35)] p-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="AMBIGUOUS" large />
            <p className="text-sm text-[#A8AABC]">
              Several official records match — pick one. NORO will not guess.
            </p>
          </div>
          <ul className="mt-4 space-y-2">
            {candidates.map((c) => (
              <li key={c.lei}>
                <button
                  type="button"
                  className="w-full rounded-xl border border-[rgba(124,92,255,0.12)] bg-[rgba(10,14,39,0.55)] px-3 py-3 text-left transition duration-300 hover:border-[rgba(124,92,255,0.45)] hover:shadow-[0_0_20px_rgba(124,92,255,0.2)]"
                  onClick={() => run({ lei: c.lei, query })}
                >
                  <div className="font-medium text-white">{c.legalName}</div>
                  <div className="mt-1 font-mono text-xs text-[#6E7281]">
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
            <div className="noro-card border-[rgba(245,185,66,0.25)] p-4">
              <p className="text-sm text-[#A8AABC]">
                Other close GLEIF matches — switch if this isn&apos;t the right entity:
              </p>
              <ul className="mt-3 space-y-2">
                {altCandidates
                  .filter((c) => c.lei !== profile.fields.lei.value)
                  .map((c) => (
                    <li key={c.lei}>
                      <button
                        type="button"
                        className="w-full rounded-xl border border-[rgba(124,92,255,0.12)] bg-[rgba(10,14,39,0.55)] px-3 py-3 text-left transition hover:border-[rgba(124,92,255,0.4)]"
                        onClick={() => run({ lei: c.lei, query: query || profile.query })}
                      >
                        <div className="font-medium text-white">{c.legalName}</div>
                        <div className="mt-1 font-mono text-xs text-[#6E7281]">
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
          <p className="text-sm text-[#A8AABC]">
            Example from a live GLEIF + SEC check — try your own company above.
          </p>
          <ProfileCard profile={exampleProfile} caption="Live example · not a mock" />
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

      <FeedbackPrompt product="verify" ready={Boolean(profile)} />
    </div>
  );
}
