"use client";

import { useState } from "react";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { AiNativeBadge } from "./AiNativeBadge";
import { NdButton } from "./ui";
import { CompanyRow, EmptyState } from "./ds";

type Hit = {
  id: string;
  name: string;
  domain: string | null;
  country: string | null;
  industry: string | null;
  companyClass?: string;
  confidence: number;
  freshness?: string;
  sources: string[];
  whyMatched: string[];
  evidence?: Array<{ sourceId: string; externalId: string; observedAt: string }>;
  verificationStatus?: string;
  uncertainty?: string[];
  signals?: Array<{ kind: string; value: number | null }>;
};

export type AiAnalysisView =
  | { status: "GENERATED"; label: string; model: string; summary: string; claims: { text: string; evidenceIds: string[] }[]; questions: string[]; limitations: string[] }
  | { status: "UNAVAILABLE"; label: string; reason: string };

export type AiResult = {
  brain?: {
    STATUS: string; objective: string;
    executions: Array<{ stage: string; status: string; errors: string[] }>;
    errors: Array<{ code: string }>;
  };
  summary?: string;
  summaryKind?: string;
  uncertainty?: string;
  results?: Hit[];
  coverage?: { searched?: number; matched: number };
  inventedRows?: boolean;
  people?: { note: string; premiumRequired?: boolean };
  analysis?: AiAnalysisView;
  evidenceFacts?: Array<{ id: string; kind: string; text: string; source: string }>;
};

const UNAVAILABLE_COPY: Record<string, string> = {
  ai_not_enabled: "AI analysis is not enabled for this workspace yet. The summary above is generated deterministically from stored records, not by an AI model.",
  no_evidence: "No stored evidence was found, so no AI analysis was attempted.",
  ai_daily_limit: "The daily AI analysis limit was reached. The evidence summary above is still accurate.",
  ai_provider_error: "The AI provider failed. The evidence summary above is still accurate; nothing was invented.",
  intelligence_plan_required: "AI analysis uses your NORO Intelligence allowance. Start the Intelligence trial or upgrade to add it. Nothing was charged.",
  ai_output_rejected: "The AI response could not be grounded in the cited evidence, so it was discarded.",
};

export function AiAnalysisPanel({ analysis, facts }: { analysis: AiAnalysisView; facts?: AiResult["evidenceFacts"] }) {
  if (analysis.status === "UNAVAILABLE") {
    return (
      <div className="noro-intel-layer noro-intel-layer--muted">
        <p className="noro-intel-layer__kicker">AI analysis · unavailable</p>
        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">{UNAVAILABLE_COPY[analysis.reason] ?? "AI analysis is unavailable."}</p>
      </div>
    );
  }
  return (
    <div className="noro-intel-layer noro-intel-layer--ai">
      <p className="noro-intel-layer__kicker">AI-generated analysis · {analysis.model}</p>
      <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-primary)]">{analysis.summary}</p>
      {analysis.claims.length ? (
        <ul className="mt-3 space-y-2.5 text-[13px] text-[var(--text-secondary)]">
          {analysis.claims.map((c, i) => (
            <li key={i} className="border-l-2 border-[var(--accent-cyan)]/35 pl-3">
              <span>{c.text}</span>
              <span className="mt-1 block font-mono text-[11px] text-[var(--text-muted)]">Cites {c.evidenceIds.join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {analysis.questions.length ? (
        <div className="mt-3">
          <p className="noro-intel-layer__kicker">Open questions</p>
          <p className="text-[12px] text-[var(--text-muted)]">{analysis.questions.join(" · ")}</p>
        </div>
      ) : null}
      {analysis.limitations.length ? (
        <div className="mt-3">
          <p className="noro-intel-layer__kicker">Limitations</p>
          <p className="text-[12px] text-amber-100/75">{analysis.limitations.join(" · ")}</p>
        </div>
      ) : null}
      {facts?.length ? <p className="mt-3 text-[11px] text-[var(--text-muted)]">{facts.length} fact{facts.length === 1 ? "" : "s"} available for citation.</p> : null}
      <p className="mt-3 text-[11px] text-[var(--text-muted)]">Verify against sources before decisions. Inference is never sold as registry fact.</p>
    </div>
  );
}

export function NoroAi({
  product,
  initialQuery,
  busy,
  onAsk,
  onOpen,
  onSave,
  onPeople,
  onWatch,
  onCampaign,
  onApi,
}: {
  product: NoroProductId;
  initialQuery?: string;
  busy?: boolean;
  onAsk: (q: string) => Promise<AiResult | null>;
  onOpen?: (hit: Hit) => void;
  onSave?: (hit: Hit) => void;
  onPeople?: (hit: Hit) => void;
  onWatch?: (hit: Hit) => void;
  onCampaign?: (hit: Hit) => void;
  onApi?: (hit: Hit) => void;
}) {
  const spec = PRODUCT_ROUTE_MAP[product];
  const [q, setQ] = useState<string>(initialQuery?.trim().slice(0, 2000) || spec.homePrompt);
  const [result, setResult] = useState<AiResult | null>(null);

  async function run() {
    const text = q.trim();
    if (!text) return;
    setResult(null);
    const json = await onAsk(text);
    if (!json) return;
    setResult(json);
  }

  const matched = result?.coverage?.matched ?? result?.results?.length ?? 0;
  const searched = result?.coverage?.searched;

  return (
    <section className="noro-command-surface">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">N0RO command</p>
          <h2 className="mt-1 text-[1.15rem] font-semibold tracking-tight text-[var(--text-primary)]">{spec.name}</h2>
          <p className="mt-1 max-w-xl text-[13px] text-[var(--text-secondary)]">Ask the evidence graph. Deterministic summary first; grounded AI only when enabled and useful.</p>
        </div>
        {result ? (
          <p className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {matched} match{matched === 1 ? "" : "es"}
            {searched != null ? ` · ${searched} searched` : ""}
          </p>
        ) : null}
      </header>

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label className="sr-only" htmlFor={`noro-ask-${product}`}>Question</label>
        <textarea
          id={`noro-ask-${product}`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          rows={3}
          className="noro-command-surface__input"
          placeholder={spec.homePrompt}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-[var(--text-muted)]">Empty stays empty. No invented companies, contacts, or metrics.</p>
          <NdButton type="submit" disabled={busy || !q.trim()}>
            {busy ? "Reading evidence…" : "Ask"}
          </NdButton>
        </div>
      </form>

      {result ? (
        <div className="mt-6 space-y-4">
          <div className="noro-intel-layer noro-intel-layer--fact">
            <p className="noro-intel-layer__kicker">Verified / stored evidence · not AI-written</p>
            <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--text-primary)]">{result.summary || "No deterministic summary was produced."}</p>
            {result.summaryKind ? <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">{result.summaryKind}</p> : null}
          </div>

          {result.analysis ? <AiAnalysisPanel analysis={result.analysis} facts={result.evidenceFacts} /> : null}

          {result.uncertainty ? (
            <div className="noro-intel-layer noro-intel-layer--warn">
              <p className="noro-intel-layer__kicker">Unknown / uncertainty</p>
              <p className="mt-1 text-[13px] text-amber-100/85">{result.uncertainty}</p>
            </div>
          ) : null}

          {result.brain ? (
            <details className="noro-intel-layer noro-intel-layer--muted">
              <summary className="cursor-pointer text-[13px] text-[var(--text-secondary)]">
                Research trace · {result.brain.STATUS} · {result.brain.objective}
              </summary>
              <ol className="mt-2 space-y-1 text-[12px] text-[var(--text-muted)]">
                {result.brain.executions.map((step, i) => (
                  <li key={`${step.stage}-${i}`}>{step.stage}: {step.status}{step.errors.length ? ` · ${step.errors.join(", ")}` : ""}</li>
                ))}
              </ol>
              {result.brain.errors.length ? (
                <p className="mt-2 text-[12px] text-amber-100/80">Evidence gaps: {result.brain.errors.map(e => e.code).join(" · ")}</p>
              ) : null}
            </details>
          ) : null}

          {result.inventedRows ? (
            <p className="text-[13px] text-rose-200">N0RO will not invent rows.</p>
          ) : null}
          {result.people?.premiumRequired ? (
            <p className="text-[13px] text-[var(--text-muted)]">{result.people.note}</p>
          ) : null}

          {(result.results?.length ?? 0) === 0 ? (
            <EmptyState
              title="No stored matches"
              body="The graph was searched. Nothing was invented to fill this view."
            />
          ) : null}

          <div className="space-y-2">
            {(result.results ?? []).map((hit) => (
              <article key={hit.id} className="noro-intel-hit">
                <CompanyRow
                  id={hit.id}
                  name={hit.name}
                  domain={hit.domain}
                  location={hit.country}
                  industry={hit.industry}
                  confidence={hit.confidence}
                  sources={hit.sources}
                  freshness={hit.freshness}
                />
                <p className="mt-2 text-[12px] text-[var(--text-muted)]">{hit.whyMatched.join(" · ")}</p>
                <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
                  Verification: {hit.verificationStatus ?? "Unknown"} · Last checked: {hit.freshness ?? "Unknown"} · Confidence: {Math.round(hit.confidence * 100)}%
                </p>
                <p className="mt-2 text-[12px] text-amber-100/75">
                  Uncertainty: {hit.uncertainty?.length ? hit.uncertainty.join(" · ") : "No issues recorded; absence of a recorded conflict does not prove agreement."}
                </p>
                <ul className="mt-2 space-y-1 font-mono text-[11px] text-[var(--text-muted)]">
                  {(hit.evidence ?? []).map((e, i) => (
                    <li key={i}>Source: {e.sourceId} · Record: {e.externalId} · Observed: {e.observedAt}</li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  {onOpen ? <NdButton variant="secondary" onClick={() => onOpen(hit)}>Open company</NdButton> : null}
                  {onSave ? <NdButton variant="ghost" onClick={() => onSave(hit)}>Save list</NdButton> : null}
                  {onPeople ? <NdButton variant="ghost" onClick={() => onPeople(hit)}>Find people</NdButton> : null}
                  {onWatch ? <NdButton variant="ghost" onClick={() => onWatch(hit)}>Watch</NdButton> : null}
                  {onCampaign ? <NdButton variant="ghost" onClick={() => onCampaign(hit)}>Create campaign</NdButton> : null}
                  {onApi ? <NdButton variant="ghost" onClick={() => onApi(hit)}>Open API request</NdButton> : null}
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
