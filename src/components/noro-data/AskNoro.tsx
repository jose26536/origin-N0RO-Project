"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NdButton } from "@/components/noro-data/ui";
import {
  AskNoroInput,
  CompanyRow,
  ConfidenceBadge,
  EmptyState,
  FreshnessBadge,
} from "./ds";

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
  signals?: Array<{ kind: string; value: number | null }>;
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
  coverage?: {
    canonicalCompanies: number;
    searched?: number;
    candidates?: number;
    matched: number;
    rejected?: number;
  };
  inventedRows?: boolean;
  storeFirst?: boolean;
};

export function AskNoro({
  product,
  busy,
  onAsk,
  onSave,
  onOpen,
}: {
  product: "api" | "leads" | "intelligence";
  busy?: boolean;
  onAsk: (body: { q: string; refine: boolean; product: string }) => Promise<AskResult | null>;
  onSave?: (hit: AskHit) => void;
  onOpen?: (hit: AskHit) => void;
}) {
  const searchParams = useSearchParams();
  const preset = searchParams.get("q") ?? "";
  const [q, setQ] = useState(
    preset ||
      (product === "intelligence"
        ? "Find public companies related to AI"
        : "Find US software companies with a known domain"),
  );
  const [refine, setRefine] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);

  useEffect(() => {
    if (preset) setQ(preset);
  }, [preset]);

  async function run(text: string, nextRefine = refine) {
    const json = await onAsk({ q: text, refine: nextRefine, product });
    setResult(json);
    if (json) setRefine(true);
  }

  const coverage = result?.coverage;
  const hits = result?.results ?? [];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#0b0d12] p-4 sm:p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--noro-accent)]">
          Ask NORO
        </p>
        <h2 className="mt-1 text-[20px] font-bold text-white">Search the owned graph in natural language</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#9b98a8]">
          Deterministic plan over stored companies. Concise match reasons only. No invented rows.
        </p>
        <div className="mt-4">
          <AskNoroInput value={q} onChange={setQ} onSubmit={() => void run(q)} busy={busy} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-[12px] text-[#9b98a8]">
          <input type="checkbox" checked={refine} onChange={(e) => setRefine(e.target.checked)} />
          Refine previous request
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            "Only companies with verified domains",
            "Show companies that changed recently",
            "Find companies with multiple independent sources",
            "Save these companies as a lead list",
          ].map((hint) => (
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
      </div>

      {coverage ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <CoverageTile label="Searched" value={coverage.searched ?? coverage.canonicalCompanies} />
          <CoverageTile label="Candidates" value={coverage.candidates ?? coverage.matched} />
          <CoverageTile label="Matches" value={coverage.matched} />
          <CoverageTile label="Rejected" value={coverage.rejected ?? 0} />
        </div>
      ) : null}

      {result && hits.length === 0 ? (
        <EmptyState
          title="No stored company satisfied every constraint."
          body="NORO will not fabricate matches. Broaden the query or remove a filter."
        />
      ) : null}

      {hits.length ? (
        <div className="overflow-hidden rounded-xl border border-white/8">
          <div className="hidden border-b border-white/8 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6b7280] sm:grid sm:grid-cols-[1.4fr_0.8fr_0.7fr_0.5fr_0.5fr]">
            <span>Company</span>
            <span>Domain</span>
            <span>Location / industry</span>
            <span>Confidence</span>
            <span>Sources</span>
          </div>
          {hits.map((hit) => (
            <div key={hit.id} className="border-b border-white/[0.04] last:border-0">
              <CompanyRow
                name={hit.name}
                id={hit.id}
                domain={hit.domain}
                location={hit.country}
                industry={hit.industry}
                confidence={hit.confidence}
                sources={hit.sources}
                freshness={hit.freshness}
                onOpen={() => onOpen?.(hit)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3">
                <p className="text-[12px] text-[#9b98a8]">{hit.whyMatched.join(" · ")}</p>
                <div className="flex items-center gap-3">
                  <ConfidenceBadge value={hit.confidence} />
                  <FreshnessBadge value={hit.freshness} />
                  {onSave ? (
                    <NdButton type="button" variant="secondary" onClick={() => onSave(hit)}>
                      Save
                    </NdButton>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {result?.inventedRows === false ? (
        <p className="text-[12px] text-[#6b7280]">No invented rows · store-first · plan {result.interpreted?.version}</p>
      ) : null}
    </div>
  );
}

function CoverageTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/8 bg-[#0e1118] px-4 py-3">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">{label}</p>
      <p className="mt-1 text-[22px] font-extrabold tabular-nums text-white">{value.toLocaleString("en-US")}</p>
    </div>
  );
}
