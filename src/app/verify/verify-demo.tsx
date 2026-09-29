"use client";

import { useEffect, useState, useTransition } from "react";
import { Search } from "lucide-react";
import type { VerifiedField, VerifiedProfile, VerifyCandidate } from "@/lib/noro-data/verify/types";
import {
  VERIFY_FREE_LIMIT,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify/types";
import { FeedbackPrompt } from "@/components/noro-data/FeedbackPrompt";

type Quota = { used: number; remaining: number; paywall: boolean; kind?: string };

type Entitlement =
  | { kind: "free"; used: number; remaining: number; paywall: boolean }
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
          <SourcePill label={field.source} />
          <time dateTime={field.retrievedAt}>{new Date(field.retrievedAt).toLocaleString()}</time>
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
        <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">
          {profile.fields.legalName.value ?? profile.query}
        </h2>
        <p className="text-sm text-[#A8AABC]">
          Sources checked:{" "}
          <span className="text-white">{profile.sourcesUsed.join(" · ")}</span>
          <span className="mx-2 text-[#6E7281]">·</span>
          <time dateTime={profile.retrievedAt}>{new Date(profile.retrievedAt).toLocaleString()}</time>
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
        {requestId ? <p className="font-mono text-[11px] text-[#6E7281]">request-id {requestId}</p> : null}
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
    const billing = params.get("billing");
    if (billing === "success") {
      setNotice("Checkout completed — if you signed in, paid checks refresh on the next verify.");
      void fetch("/api/v1/verify")
        .then((r) => r.json())
        .then((data: { quota?: Quota; entitlement?: Entitlement }) => {
          if (data.quota) setQuota(data.quota);
          if (data.entitlement) setEntitlement(data.entitlement);
        })
        .catch(() => undefined);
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
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!query.trim()) return;
          run({ query: query.trim() });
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
            placeholder="Enter company name..."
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
          Preview: {VERIFY_FREE_LIMIT} checks · Then ${VERIFY_PAID_MONTHLY_USD}/mo · 2-day trial · card
          required
        </span>
        {paid ? (
          <span className="noro-chip noro-chip-confirmed">Paid · {entitlement.remaining} left</span>
        ) : quota ? (
          <span className="noro-chip noro-chip-inactive">{quota.remaining} free left</span>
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
        <div className="noro-card border-[rgba(245,185,66,0.35)] p-5 text-sm text-[#fff4d6]">
          <p className="font-medium text-white">You&apos;ve used your {VERIFY_FREE_LIMIT} preview checks.</p>
          <p className="mt-1 text-[#A8AABC]">
            Start a 2-day free trial (card required, $0 today). Then ${VERIFY_PAID_MONTHLY_USD}/month
            for {VERIFY_PAID_CHECKS} checks unless canceled.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="noro-btn noro-btn-primary"
              onClick={() => {
                void fetch("/api/noro-data/launch", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    action: "event",
                    kind: "trial_checkout_start",
                    product: "verify",
                  }),
                }).catch(() => undefined);
                void fetch("/api/noro-data/billing/checkout", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ product: "verify" }),
                })
                  .then(async (r) => {
                    const data = (await r.json()) as {
                      ok?: boolean;
                      url?: string;
                      message?: string;
                      code?: string;
                    };
                    if (data.ok && data.url) {
                      window.location.href = data.url;
                      return;
                    }
                    setError(
                      data.message ||
                        (data.code === "no_session"
                          ? "Sign in at /data first, then return here to upgrade."
                          : "Checkout unavailable right now."),
                    );
                  })
                  .catch(() => setError("Checkout unavailable right now."));
              }}
            >
              Start Free Trial — ${VERIFY_PAID_MONTHLY_USD}/mo
            </button>
            <a href="#pricing" className="noro-btn noro-btn-secondary">
              See pricing
            </a>
          </div>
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
        <div className="rounded-2xl border border-dashed border-[rgba(124,92,255,0.2)] bg-[rgba(17,22,41,0.4)] px-5 py-16 text-center">
          <p className="text-[2rem] font-semibold text-white">Enter a company name to verify</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#A8AABC]">
            Results show legal identity with source and retrieval date on every field — including honest
            not-found and not-proven states.
          </p>
        </div>
      ) : null}

      <FeedbackPrompt product="verify" ready={Boolean(profile)} />
    </div>
  );
}
