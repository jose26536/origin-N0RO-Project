"use client";

import { useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import { brandCopy, StatusBadge } from "@/components/n0ro/brand";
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

const STATUS_ORDER = ["OFFICIAL_SOURCE", "CROSS_VERIFIED", "SINGLE_SOURCE", "CONFLICTING", "AMBIGUOUS", "REPORTED_NOT_PROVEN", "NOT_FOUND"] as const;
const STATUS_COLOR: Record<string, string> = {
  OFFICIAL_SOURCE: "#2BD982",
  CROSS_VERIFIED: "#5EF0D0",
  SINGLE_SOURCE: "#7FB2FF",
  CONFLICTING: "#FF8FA3",
  AMBIGUOUS: "#D9A2FF",
  REPORTED_NOT_PROVEN: "#F5C96A",
  NOT_FOUND: "#5D6176",
};

function displayValue(field: VerifiedField): string {
  if (field.value === null || field.value === undefined || field.value === "") {
    if (field.status === "NOT_FOUND") return "Not found";
    if (field.status === "REPORTED_NOT_PROVEN") return "Not reported by source";
    return "—";
  }
  return String(field.value);
}

function utc(iso: string) {
  return new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

const FIELD_LABELS: Array<[keyof VerifiedProfile["fields"], string]> = [
  ["legalName", "Legal name"],
  ["lei", "LEI"],
  ["entityStatus", "Entity status"],
  ["registrationStatus", "Registration"],
  ["jurisdiction", "Jurisdiction"],
  ["legalForm", "Legal form"],
  ["registrationAuthority", "Reg. authority"],
  ["registrationNumber", "Reg. number"],
  ["registeredAddress", "Registered address"],
  ["headquartersAddress", "Headquarters"],
  ["parentLei", "Parent LEI"],
  ["ultimateParentLei", "Ultimate parent"],
  ["secCik", "SEC CIK"],
  ["secTicker", "SEC ticker"],
];

function FieldRow({ label, field }: { label: string; field: VerifiedField }) {
  const empty = field.value === null || field.value === undefined || field.value === "";
  return (
    <tr>
      <td className="n-mono whitespace-nowrap text-[12px] uppercase tracking-[0.08em] text-[var(--fg-3)]">{label}</td>
      <td className="min-w-[200px]">
        <span className={`block break-words ${empty ? "text-[var(--fg-4)]" : "n-cell-strong"}`}>{displayValue(field)}</span>
        {field.note ? <span className="mt-1 block text-[12px] leading-relaxed text-[var(--fg-3)]">{field.note}</span> : null}
      </td>
      <td><StatusBadge status={field.status} /></td>
      <td className="whitespace-nowrap">
        {field.sourceUrl ? (
          <a className="n-source hover:text-[var(--fg-1)]" href={field.sourceUrl} target="_blank" rel="noreferrer">
            <span className="n-source__name">{field.source}</span> ↗
          </a>
        ) : (
          <span className="n-source"><span className="n-source__name">{field.source}</span></span>
        )}
      </td>
      <td className="n-mono whitespace-nowrap text-[12px] text-[var(--fg-3)]">
        <time dateTime={field.retrievedAt}>{utc(field.retrievedAt)}</time>
      </td>
    </tr>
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl">
          <p className="text-[14px] font-semibold">Optional AI analysis</p>
          <p className="mt-1 text-[13px] text-[var(--fg-3)]">
            Registry facts above are deterministic from official sources. N0RO AI analysis is optional and cites only stored evidence — it never rewrites the registry check. Uses 1 Intelligence ask, charged only when an analysis is produced.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void analyze()} className="n-btn n-btn--secondary n-btn--sm">
            {busy ? "Analyzing…" : "Analyze with N0RO AI"}
          </button>
          <a href={intelligenceHref} className="n-btn n-btn--ghost n-btn--sm">Open in Intelligence →</a>
        </div>
      </div>
      {error ? (
        <p className="n-notice n-notice--error" role="alert">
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
        <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-4" style={{ boxShadow: "inset 2px 0 0 #2BD982" }}>
          <p className="n-mono text-[12px] uppercase tracking-[0.12em] text-[#2BD982]">Evidence summary · not AI-written</p>
          <p className="mt-2 text-[14px] leading-relaxed">{ask.summary}</p>
        </div>
      ) : null}
      {ask?.analysis ? <AiAnalysisPanel analysis={ask.analysis} facts={ask.evidenceFacts} /> : null}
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
  const fields = FIELD_LABELS.map(([key, label]) => ({ key, label, field: profile.fields[key] }));
  const counts = STATUS_ORDER.map((st) => ({ status: st, n: fields.filter((f) => f.field.status === st).length })).filter((c) => c.n > 0);
  const total = fields.length;
  const bySource = Array.from(
    fields.reduce((m, f) => {
      const cur = m.get(f.field.source) ?? { source: f.field.source, n: 0, at: f.field.retrievedAt, url: f.field.sourceUrl };
      cur.n += 1;
      if (f.field.retrievedAt > cur.at) cur.at = f.field.retrievedAt;
      m.set(f.field.source, cur);
      return m;
    }, new Map<string, { source: string; n: number; at: string; url: string | null }>()).values(),
  );
  return (
    <article className="space-y-5">
      {caption ? <p className="n-mono text-[12px] uppercase tracking-[0.12em] text-[#2BD982]">{caption}</p> : null}
      <div className="grid gap-5 2xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Summary */}
        <aside className="space-y-5">
          <div className="n-card n-card--raised overflow-hidden">
            <div className="relative p-5">
              <div className="relative">
                <StatusBadge status={profile.verificationStatus} />
                <h2 className="mt-4 break-words text-[24px] font-semibold leading-tight tracking-[-0.025em]">{profile.fields.legalName.value ?? profile.query}</h2>
                <p className="n-mono mt-2 break-all text-[12px] text-[var(--fg-3)]">LEI {profile.fields.lei.value ?? "not resolved"}</p>
                {profile.companyId ? (
                  <p className="n-mono mt-1 break-all text-[12px] text-[var(--fg-3)]">
                    N0RO company ID <span className="text-[var(--fg-1)]" data-testid="verify-company-id">{profile.companyId}</span>
                  </p>
                ) : null}
                <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--line-1)] pt-4 text-[12px]">
                  <div><dt className="text-[var(--fg-4)]">Matched by</dt><dd className="mt-0.5 font-medium">{profile.matchedBy.toLowerCase()}</dd></div>
                  <div><dt className="text-[var(--fg-4)]">Query</dt><dd className="mt-0.5 truncate font-medium">{profile.query}</dd></div>
                  <div className="col-span-2"><dt className="text-[var(--fg-4)]">Checked</dt><dd className="n-mono mt-0.5">{utc(profile.retrievedAt)}{cacheHit ? " · cached" : ""}</dd></div>
                </dl>
              </div>
            </div>
          </div>

          <div className="n-panel p-5">
            <p className="n-eyebrow">Field status</p>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/5" role="img" aria-label="Field status distribution">
              {counts.map((c) => (
                <span key={c.status} style={{ width: `${(c.n / total) * 100}%`, background: STATUS_COLOR[c.status] }} />
              ))}
            </div>
            <ul className="mt-4 space-y-2">
              {counts.map((c) => (
                <li key={c.status} className="flex items-center justify-between gap-3">
                  <StatusBadge status={c.status} />
                  <span className="n-mono text-[12px] tabular-nums text-[var(--fg-2)]">{c.n} / {total}</span>
                </li>
              ))}
            </ul>
            <p className="n-small mt-4">Counts of the {total} fields below. Statuses come from the sources, not from a model.</p>
          </div>

          <div className="n-panel p-5">
            <p className="n-eyebrow">Evidence trail</p>
            <ol className="n-timeline mt-4" style={{ ["--accent" as string]: "#2BD982" }}>
              <li className="n-timeline__item">
                <span className="n-timeline__dot" />
                <p className="text-[13px] font-medium">Query received</p>
                <p className="n-mono text-[12px] text-[var(--fg-3)]">“{profile.query}” · matched by {profile.matchedBy.toLowerCase()}</p>
              </li>
              {bySource.map((src) => (
                <li key={src.source} className="n-timeline__item">
                  <span className="n-timeline__dot" />
                  <p className="text-[13px] font-medium">
                    {src.url ? <a href={src.url} target="_blank" rel="noreferrer" className="hover:underline">{src.source} ↗</a> : src.source}
                  </p>
                  <p className="n-mono text-[12px] text-[var(--fg-3)]">{src.n} field{src.n === 1 ? "" : "s"} · retrieved {utc(src.at)}</p>
                </li>
              ))}
            </ol>
          </div>
        </aside>

        {/* Field evidence */}
        <div className="min-w-0 space-y-5">
          <div className="n-table-wrap">
            <table className="n-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Value</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Retrieved</th>
                </tr>
              </thead>
              <tbody>
                {fields.map((f) => (
                  <FieldRow key={f.key} label={f.label} field={f.field} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="n-small">{brandCopy(profile.disclaimer)}</p>
          {profile.attribution ? <p className="n-small text-[var(--fg-4)]">{profile.attribution}</p> : null}
          <div className="n-panel p-5">
            <VerifyAnalysis profile={profile} />
          </div>
          {requestId ? <p className="n-mono text-[12px] text-[var(--fg-4)]">request-id {requestId}</p> : null}
        </div>
      </div>
    </article>
  );
}

export default function VerifyDemo({
  exampleProfile,
}: {
  exampleProfile?: VerifiedProfile | null;
}) {
  const searchParams = useSearchParams();
  // URL-driven initial state is read during render, not set from an effect.
  const [query, setQuery] = useState(() => searchParams?.get("company")?.slice(0, 200) ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    const billing = searchParams?.get("billing");
    if (billing === "success") return "Confirming checkout…";
    if (billing === "cancel") return "Checkout canceled — you can upgrade anytime from pricing.";
    return null;
  });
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
    const billing = params.get("billing");
    if (billing === "success") {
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
      <section className="relative overflow-hidden rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-5 sm:p-7">
        <div className="n-grid-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_60%_100%_at_100%_0%,#000,transparent)]" aria-hidden />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              <ShieldCheck className="h-4 w-4 text-[#2BD982]" /> Check a legal entity
            </p>
            {paid ? (
              <span className="n-status n-status--official">Paid · {entitlement.remaining} checks left</span>
            ) : quota ? (
              <span className="n-chip n-chip--mono">{quota.remaining} checks left</span>
            ) : null}
          </div>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row"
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
            <div className="n-search !h-14 flex-1">
              <Search className={`h-4 w-4 flex-none transition-colors ${focused ? "text-[#2BD982]" : "text-[var(--fg-3)]"}`} aria-hidden />
              <input
                id="verify-query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="Legal name, domain or UK company number — e.g. Stripe, Inc."
                autoComplete="organization"
              />
            </div>
            <button type="submit" disabled={pending || !query.trim()} className="n-btn n-btn--primary n-btn--lg h-14 px-7">
              {pending ? "Verifying…" : (<>Verify <ArrowRight className="h-4 w-4" /></>)}
            </button>
          </form>
          <p className="n-mono mt-3 text-[12px] text-[var(--fg-4)]">
            $0 today · 2-day trial: {VERIFY_FREE_LIMIT} checks · Card required · Then ${VERIFY_PAID_MONTHLY_USD} every month unless canceled before trial end
          </p>
        </div>
      </section>

      {notice ? <div className="n-notice n-notice--brand" role="status">{notice}</div> : null}

      {pending ? (
        <div className="n-panel p-6" role="status" aria-live="polite">
          <p className="flex items-center gap-2.5 text-[13px] text-[var(--fg-2)]">
            <span className="noro-spinner" aria-hidden /> Checking official registries…
          </p>
          <div className="mt-5 grid gap-2.5">
            <span className="n-skel h-4 w-2/3" />
            <span className="n-skel h-4 w-1/2" />
            <span className="n-skel h-4 w-3/5" />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="n-notice n-notice--error block" role="alert">
          {error}
          {requestId ? <p className="n-mono mt-2 text-[12px] opacity-70">request-id {requestId}</p> : null}
        </div>
      ) : null}

      {paywall ? (
        <div className="n-notice n-notice--warn block">
          <p className="font-medium">A Verify trial or active subscription with remaining allowance is required.</p>
          <p className="mt-1 opacity-80">N0RO Verify is ${VERIFY_PAID_MONTHLY_USD}/month for {VERIFY_PAID_CHECKS} checks per billing period.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="/data/billing?product=verify#verify" className="n-btn n-btn--light n-btn--sm">Start free trial / Manage billing</a>
            <a href="#pricing" className="n-btn n-btn--secondary n-btn--sm">See plan</a>
          </div>
        </div>
      ) : null}

      {ukCandidates?.length ? (
        <div className="n-panel overflow-hidden" data-testid="verify-uk-candidates">
          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line-1)] px-5 py-4">
            <StatusBadge status="AMBIGUOUS" />
            <p className="text-[13px] text-[var(--fg-2)]">UK companies on Companies House with a similar name — pick one. N0RO will not guess.</p>
          </div>
          <ul className="divide-y divide-[var(--line-1)]">
            {ukCandidates.map((c) => (
              <li key={c.companyId}>
                <button type="button" className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03]" onClick={() => run({ query, companyNumber: c.companyNumber, registry: "CH" })}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.legalName}</span>
                    <span className="n-mono mt-0.5 block text-[12px] text-[var(--fg-3)]">
                      {c.companyNumber} · {c.status ?? "—"}
                      {c.incorporatedOn ? ` · since ${c.incorporatedOn}` : ""}
                    </span>
                    {c.addressSnippet ? <span className="mt-0.5 block text-[12px] text-[var(--fg-4)]">{c.addressSnippet}</span> : null}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--fg-3)]" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {candidates?.length ? (
        <div className="n-panel overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line-1)] px-5 py-4">
            <StatusBadge status="AMBIGUOUS" />
            <p className="text-[13px] text-[var(--fg-2)]">Several official records match — pick one. N0RO will not guess or merge.</p>
          </div>
          <ul className="divide-y divide-[var(--line-1)]">
            {candidates.map((c) => (
              <li key={c.lei}>
                <button type="button" className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03]" onClick={() => run({ lei: c.lei, query })}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.legalName}</span>
                    <span className="n-mono mt-0.5 block text-[12px] text-[var(--fg-3)]">{c.lei} · {c.jurisdiction ?? "—"} · {c.entityStatus ?? "—"}</span>
                  </span>
                  <span className="n-mono text-[12px] text-[var(--fg-4)]">score {c.score}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--fg-3)]" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {profile ? (
        <div className="space-y-5">
          <ProfileCard profile={profile} requestId={requestId} cacheHit={cacheHit} />
          {altCandidates?.length ? (
            <div className="n-panel p-5">
              <p className="text-[13px] text-[var(--fg-2)]">Other close GLEIF matches — switch if this isn&apos;t the right entity:</p>
              <ul className="mt-3 grid gap-2 md:grid-cols-2">
                {altCandidates
                  .filter((c) => c.lei !== profile.fields.lei.value)
                  .map((c) => (
                    <li key={c.lei}>
                      <button type="button" className="w-full rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] px-3.5 py-3 text-left transition-colors hover:border-[var(--line-3)]" onClick={() => run({ lei: c.lei, query: query || profile.query })}>
                        <span className="block font-medium">{c.legalName}</span>
                        <span className="n-mono mt-0.5 block text-[12px] text-[var(--fg-3)]">{c.lei} · {c.jurisdiction ?? "—"} · {c.entityStatus ?? "—"}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {showExample && exampleProfile ? (
        <ProfileCard profile={exampleProfile} caption={`Example · real GLEIF + SEC EDGAR check retrieved ${exampleProfile.retrievedAt.slice(0, 10)} · try your own company above`} />
      ) : null}

      {!pending && !hasSearched && !showExample ? (
        <div className="n-empty">
          <p className="text-[16px] font-semibold">Enter a company name to verify</p>
          <p className="max-w-md text-[13px] text-[var(--fg-3)]">Results show legal identity with source and retrieval date on every field — including honest not-found and not-proven states.</p>
        </div>
      ) : null}

      <FeedbackPrompt product="verify" ready={Boolean(profile)} />
    </div>
  );
}
