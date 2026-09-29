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
  signals?: Array<{ kind: string; value: number | null }>;
};

export type AiResult = {
  summary?: string;
  results?: Hit[];
  coverage?: { searched?: number; matched: number };
  inventedRows?: boolean;
  people?: { note: string; premiumRequired?: boolean };
};

export function NoroAi({
  product,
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
  const [q, setQ] = useState<string>(spec.homePrompt);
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
    <section className="noro-panel rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="noro-ai-orb" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[12px] font-bold tracking-[-0.02em] text-[#F8F9FB]">NORO</p>
            <p className="noro-caption" style={{ color: spec.accent }}>
              {spec.name}
            </p>
            <AiNativeBadge size="sm" />
          </div>
          <p className="mt-1 text-[13px] text-[#A8AABC]">{spec.subtitle}</p>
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
          rows={4}
          className="w-full max-w-[700px] resize-y rounded-xl border border-[rgba(124,92,255,0.16)] bg-[rgba(10,14,39,0.72)] px-4 py-3 text-[15px] text-white outline-none transition-[border-color,box-shadow] duration-150 focus:border-2 focus:border-[#7C5CFF] focus:shadow-[0_0_20px_rgba(124,92,255,0.3)]"
          placeholder={
            product === "intelligence"
              ? "E.g., What's Apple's revenue model?"
              : spec.homePrompt
          }
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-[#6E7281]">Answers cite stored companies only. Empty stays empty.</p>
          <NdButton type="submit" disabled={busy}>
            {busy ? "Reading graph…" : "Ask"}
          </NdButton>
        </div>
      </form>
      {stream || result ? (
        <div className="mt-5 rounded-xl border border-[rgba(124,92,255,0.12)] bg-[rgba(10,14,39,0.55)] p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="noro-chip noro-chip-confirmed">AI Intelligence</span>
            <span className="noro-chip noro-chip-active">Confidence high</span>
          </div>
          <p className="whitespace-pre-wrap text-[1rem] leading-[1.6] text-white">
            {stream || result?.summary}
          </p>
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
