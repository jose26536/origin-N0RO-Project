"use client";

import { useState } from "react";
import { NdButton, NdCard, NdInput } from "@/components/noro-data/ui";

type AskHit = {
  id: string;
  name: string;
  domain: string | null;
  country: string | null;
  industry: string | null;
  companyClass: string;
  confidence: number;
  freshness: string;
  sources: string[];
  whyMatched: string[];
  qualityScore: number;
};

type AskResult = {
  interpreted?: {
    version: string;
    product: string;
    filters: Record<string, unknown>;
    limit: number;
    evidence: string[];
    historicalCondition: string | null;
  };
  filters?: Record<string, unknown>;
  results?: AskHit[];
  coverage?: { canonicalCompanies: number; matched: number };
  inventedRows?: boolean;
  storeFirst?: boolean;
};

export function AskNoro({
  product,
  busy,
  onAsk,
  onSave,
}: {
  product: "api" | "leads" | "intelligence";
  busy?: boolean;
  onAsk: (body: { q: string; refine: boolean; product: string }) => Promise<AskResult | null>;
  onSave?: (hit: AskHit) => void;
}) {
  const [q, setQ] = useState(
    product === "intelligence"
      ? "Find public issuers in the United States"
      : "Find research institutions with a website",
  );
  const [refine, setRefine] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <NdCard>
        <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--noro-accent)]">Ask NORO</p>
        <h2 className="mt-1 text-[18px] font-semibold text-white">Natural language over the NORO store</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--noro-text-muted)]">
          The agent plans retrieval. It does not invent companies, contacts, or scores.
          Results are verified against the combined constraints.
        </p>
        <NdInput
          className="mt-4"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find 50 public issuers in the US"
        />
        <label className="mt-3 flex items-center gap-2 text-[12px] text-[var(--noro-text-muted)]">
          <input type="checkbox" checked={refine} onChange={(e) => setRefine(e.target.checked)} />
          Refine previous request
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <NdButton
            type="button"
            disabled={busy || !q.trim()}
            onClick={async () => {
              const json = await onAsk({ q, refine, product });
              setResult(json);
              if (json) setRefine(true);
            }}
          >
            Ask
          </NdButton>
          {["Only those with a domain", "Only the United States", "Find companies with multiple independent sources", "Show companies that changed recently"].map((hint) => (
            <NdButton
              key={hint}
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setQ(hint);
                setRefine(true);
              }}
            >
              {hint}
            </NdButton>
          ))}
        </div>
      </NdCard>
      <NdCard>
        <h3 className="text-[14px] font-semibold text-white">Interpreted request</h3>
        {result?.interpreted ? (
          <div className="mt-3 space-y-2 text-[12px] text-[var(--noro-text-muted)]">
            <p>Product: {result.interpreted.product}</p>
            <p>Limit: {result.interpreted.limit}</p>
            <p>Filters: {JSON.stringify(result.interpreted.filters)}</p>
            <p>Plan: {result.interpreted.version}</p>
            <p>
              Coverage: {result.coverage?.matched ?? 0} / {result.coverage?.canonicalCompanies ?? 0} stored
              companies
            </p>
            <p>{result.inventedRows ? "Invented rows" : "No invented rows"} · store-first</p>
          </div>
        ) : (
          <p className="mt-3 text-[13px] text-[#6b7280]">Ask a question to see the execution plan.</p>
        )}
      </NdCard>
      <div className="lg:col-span-2 space-y-3">
        {(result?.results ?? []).length === 0 && result ? (
          <p className="text-[13px] text-[#6b7280]">
            No stored company satisfied every constraint. NORO will not fabricate matches.
          </p>
        ) : null}
        {(result?.results ?? []).map((hit) => (
          <NdCard key={hit.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[15px] font-semibold text-white">{hit.name}</p>
                <p className="mt-1 font-mono text-[11px] text-[#9b98a8]">{hit.id}</p>
                <p className="mt-2 text-[12px] text-[var(--noro-text-muted)]">
                  {hit.companyClass}
                  {hit.country ? ` · ${hit.country}` : ""}
                  {hit.domain ? ` · ${hit.domain}` : ""}
                  {hit.industry ? ` · ${hit.industry}` : ""}
                </p>
              </div>
              {onSave ? (
                <NdButton type="button" variant="secondary" onClick={() => onSave(hit)}>
                  Save
                </NdButton>
              ) : null}
            </div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-[var(--noro-text-muted)]">
              {hit.whyMatched.map((why) => (
                <li key={why}>{why}</li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
              Confidence {hit.confidence.toFixed(2)} · quality {hit.qualityScore.toFixed(2)} · sources{" "}
              {hit.sources.join(" + ") || "none"} · {hit.freshness}
            </p>
          </NdCard>
        ))}
      </div>
    </div>
  );
}
