"use client";

import { useState } from "react";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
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
    return <p className="mt-4 rounded-lg border border-white/10 p-3 text-[13px] text-[#9b98a8]">{UNAVAILABLE_COPY[analysis.reason] ?? "AI analysis is unavailable."}</p>;
  }
  return (
    <div className="mt-4 rounded-xl border border-violet-400/25 bg-violet-500/[0.06] p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#c4b5fd]">AI-generated analysis · {analysis.model}</p>
      <p className="mt-2 text-[14px] leading-relaxed text-[#e5e4ff]">{analysis.summary}</p>
      {analysis.claims.length ? (
        <ul className="mt-3 space-y-2 text-[13px] text-[#d4d7e3]">
          {analysis.claims.map((c, i) => (
            <li key={i}>
              {c.text}
              <span className="ml-2 text-[11px] text-[#8b8a99]">Evidence: {c.evidenceIds.join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {analysis.questions.length ? <p className="mt-3 text-[12px] text-[#9b98a8]">Open questions: {analysis.questions.join(" · ")}</p> : null}
      {analysis.limitations.length ? <p className="mt-2 text-[12px] text-amber-100/80">Limitations: {analysis.limitations.join(" · ")}</p> : null}
      {facts?.length ? <p className="mt-2 text-[11px] text-[#6b7280]">{facts.length} cited fact{facts.length === 1 ? "" : "s"} from NORO evidence.</p> : null}
      <p className="mt-3 text-[11px] text-[#6b7280]">This analysis cites only the NORO evidence above. Verify against sources before decisions.</p>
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
  const [stream, setStream] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);

  async function run() {
    const text = q.trim();
    if (!text) return;
    setStream("");
    setResult(null);
    const json = await onAsk(text);
    if (!json) return;
    const summary = json.summary ?? "";
    let i = 0;
    const tick = () => {
      i += 3;
      setStream(summary.slice(0, i));
      if (i < summary.length) requestAnimationFrame(tick);
      else setResult(json);
    };
    if (summary) tick();
    else setResult(json);
  }

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#0b0d14] p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="noro-ai-orb" aria-hidden />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c4b5fd]">NORO AI</p>
          <p className="text-[13px] text-[#9b98a8]">{spec.name} · evidence search with AI analysis when enabled</p>
        </div>
      </div>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          rows={3}
          className="w-full resize-y rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-[15px] text-white outline-none focus:border-violet-400/60"
          placeholder={spec.homePrompt}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-[#6b7280]">Answers cite stored companies only. Empty stays empty.</p>
          <NdButton type="submit" disabled={busy}>
            {busy ? "Reading graph…" : "Ask"}
          </NdButton>
        </div>
      </form>
      {stream || result ? (
        <div className="mt-5 rounded-xl border border-white/[0.06] bg-black/30 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8b8a99]">Evidence summary · from stored records, not AI-written</p>
          <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-[#e5e4ff]">{stream || result?.summary}</p>
          {result?.analysis ? <AiAnalysisPanel analysis={result.analysis} facts={result.evidenceFacts} /> : null}
          {result?.uncertainty ? <p className="mt-3 text-sm text-amber-100/80">{result.uncertainty}</p> : null}
          {result?.brain ? (
            <details className="mt-3 text-sm text-[#c4b5fd]">
              <summary>Research: {result.brain.STATUS} · {result.brain.objective}</summary>
              <ol className="mt-2 space-y-1">
                {result.brain.executions.map((step, i) => <li key={`${step.stage}-${i}`}>{step.stage}: {step.status}{step.errors.length ? ` · ${step.errors.join(", ")}` : ""}</li>)}
              </ol>
              {result.brain.errors.length ? <p className="mt-2 text-amber-100/80">Evidence gaps: {result.brain.errors.map(e => e.code).join(" · ")}</p> : null}
            </details>
          ) : null}
          {result?.inventedRows ? (
            <p className="mt-3 text-[13px] text-rose-200">NORO AI will not invent rows.</p>
          ) : null}
          {result?.people?.premiumRequired ? (
            <p className="mt-3 text-[13px] text-[#9b98a8]">{result.people.note}</p>
          ) : null}
          {result && (result.results?.length ?? 0) === 0 ? (
            <EmptyState
              title="No stored matches"
              body="The graph was searched. Nothing was invented to fill this view."
            />
          ) : null}
          <div className="mt-4 space-y-2">
            {(result?.results ?? []).map((hit) => (
              <div key={hit.id} className="rounded-xl border border-white/[0.06] p-3">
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
                <p className="mt-2 text-[12px] text-[#9b98a8]">{hit.whyMatched.join(" · ")}</p>
                <p className="mt-2 text-xs text-stone-400">Verification: {hit.verificationStatus ?? "Unknown"} · Last checked: {hit.freshness ?? "Unknown"} · Confidence: {Math.round(hit.confidence * 100)}%</p>
                <p className="mt-2 text-xs text-amber-100/80">Uncertainty / conflicts: {hit.uncertainty?.length ? hit.uncertainty.join(" · ") : "No issues recorded; absence of a recorded conflict does not prove agreement."}</p>
                <ul className="mt-2 space-y-1 text-xs text-stone-400">{(hit.evidence ?? []).map((e,i)=><li key={i}>Source: {e.sourceId} · Record: {e.externalId} · Observed: {e.observedAt}</li>)}</ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  {onOpen ? (
                    <NdButton variant="secondary" onClick={() => onOpen(hit)}>
                      Open company
                    </NdButton>
                  ) : null}
                  {onSave ? (
                    <NdButton variant="ghost" onClick={() => onSave(hit)}>
                      Save list
                    </NdButton>
                  ) : null}
                  {onPeople ? (
                    <NdButton variant="ghost" onClick={() => onPeople(hit)}>
                      Find people
                    </NdButton>
                  ) : null}
                  {onWatch ? (
                    <NdButton variant="ghost" onClick={() => onWatch(hit)}>
                      Watch
                    </NdButton>
                  ) : null}
                  {onCampaign ? (
                    <NdButton variant="ghost" onClick={() => onCampaign(hit)}>
                      Create campaign
                    </NdButton>
                  ) : null}
                  {onApi ? (
                    <NdButton variant="ghost" onClick={() => onApi(hit)}>
                      Open API request
                    </NdButton>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
