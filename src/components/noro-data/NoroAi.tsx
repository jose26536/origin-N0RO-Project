"use client";

import { Fragment, useState } from "react";
import { ArrowRight, Bookmark, Building2, ChevronDown, CodeXml, Eye, Search, Sparkles } from "lucide-react";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { ConfidenceMeter, EmptyPanel } from "@/components/n0ro/brand";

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
    STATUS: string;
    objective: string;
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
  intelligence_plan_required: "AI analysis uses your N0RO Intelligence allowance. Start the Intelligence trial or upgrade to add it. Nothing was charged.",
  ai_output_rejected: "The AI response could not be grounded in the cited evidence, so it was discarded.",
};

function Layer({ tone, kicker, children }: { tone: "fact" | "ai" | "warn" | "muted"; kicker: string; children: React.ReactNode }) {
  const color = tone === "fact" ? "#2BD982" : tone === "ai" ? "#9A82FF" : tone === "warn" ? "#F5B942" : "var(--fg-4)";
  return (
    <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-4 sm:p-5" style={{ boxShadow: `inset 2px 0 0 ${color}` }}>
      <p className="n-mono flex items-center gap-2 text-[10.5px] uppercase tracking-[0.12em]" style={{ color }}>
        <span className="h-1.5 w-1.5 rounded-[2px]" style={{ background: color }} />
        {kicker}
      </p>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

export function AiAnalysisPanel({ analysis, facts }: { analysis: AiAnalysisView; facts?: AiResult["evidenceFacts"] }) {
  if (analysis.status === "UNAVAILABLE") {
    return (
      <Layer tone="muted" kicker="AI analysis · unavailable">
        <p className="text-[13px] leading-relaxed text-[var(--fg-3)]">{UNAVAILABLE_COPY[analysis.reason] ?? "AI analysis is unavailable."}</p>
      </Layer>
    );
  }
  return (
    <Layer tone="ai" kicker={`AI-generated analysis · ${analysis.model}`}>
      <p className="text-[14px] leading-relaxed text-[var(--fg-1)]">{analysis.summary}</p>
      {analysis.claims.length ? (
        <ul className="mt-4 space-y-2.5">
          {analysis.claims.map((c, i) => (
            <li key={i} className="rounded-lg border border-[var(--line-1)] bg-[var(--ink-2)] px-3 py-2.5 text-[13px] text-[var(--fg-2)]">
              {c.text}
              <span className="n-mono mt-1.5 flex flex-wrap gap-1.5">
                {c.evidenceIds.map((id) => (
                  <span key={id} className="rounded border border-[var(--line-2)] px-1.5 py-0.5 text-[10px] text-[var(--fg-3)]">{id}</span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {analysis.questions.length ? (
        <div className="mt-4">
          <p className="n-eyebrow">Open questions</p>
          <p className="mt-1 text-[12.5px] text-[var(--fg-3)]">{analysis.questions.join(" · ")}</p>
        </div>
      ) : null}
      {analysis.limitations.length ? (
        <div className="mt-3">
          <p className="n-eyebrow">Limitations</p>
          <p className="mt-1 text-[12.5px] text-[#f3d79b]">{analysis.limitations.join(" · ")}</p>
        </div>
      ) : null}
      {facts?.length ? <p className="n-small mt-3">{facts.length} fact{facts.length === 1 ? "" : "s"} available for citation.</p> : null}
      <p className="n-small mt-3">Verify against sources before decisions. Inference is never sold as registry fact.</p>
    </Layer>
  );
}

const STARTERS: Record<NoroProductId, string[]> = {
  leads: ["Find 10 software companies in the United States.", "B2B SaaS companies in France", "Fintech companies in the United Kingdom", "Logistics companies in Germany"],
  intelligence: ["What evidence do you have about Microsoft?", "What changed recently at Stripe?", "Companies similar to Notion in Europe"],
  api: ["Generate the API request for OpenAI company profile with sources."],
};

const PLACEHOLDER: Record<NoroProductId, string> = {
  leads: "Describe your ideal customer — industry, country, company type…",
  intelligence: "Ask about a company, a market or a change…",
  api: "Describe the company data you want to request…",
};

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
  const [asked, setAsked] = useState<string>("");

  async function run(text = q.trim()) {
    if (!text) return;
    setResult(null);
    setAsked(text);
    const json = await onAsk(text);
    if (!json) return;
    setResult(json);
  }

  const matched = result?.coverage?.matched ?? result?.results?.length ?? 0;
  const searched = result?.coverage?.searched;
  const hits = result?.results ?? [];
  const actions = { onOpen, onSave, onPeople, onWatch, onCampaign, onApi };

  return (
    <section aria-label={`${spec.name} search`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label className="sr-only" htmlFor={`noro-ask-${product}`}>
          {product === "leads" ? "Describe your ideal customer" : "Question"}
        </label>
        <div className="n-search !h-auto min-h-[56px] items-start py-2 pl-4">
          <Search className="mt-[11px] h-4 w-4 flex-none text-[var(--fg-3)]" aria-hidden />
          <textarea
            id={`noro-ask-${product}`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void run();
              }
            }}
            rows={1}
            className="min-h-[40px] flex-1 resize-none bg-transparent py-[9px] text-[15px] leading-[22px] text-[var(--fg-1)] outline-none placeholder:text-[var(--fg-4)] [field-sizing:content]"
            placeholder={PLACEHOLDER[product]}
          />
          <button type="submit" className="n-btn n-btn--primary mt-0.5 h-10" disabled={busy || !q.trim()}>
            {busy ? "Reading evidence…" : product === "leads" ? "Find companies" : "Ask"}
            {!busy ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
        </div>
        <p className="n-small mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Searches the stored N0RO graph. Empty stays empty — no invented companies, contacts or metrics.</span>
          <span className="hidden sm:inline">
            <span className="n-kbd">Enter</span> to run · <span className="n-kbd">Shift</span>+<span className="n-kbd">Enter</span> new line
          </span>
        </p>
      </form>

      {!busy && !result ? (
        <div className="mt-6">
          <p className="n-eyebrow">Start from a prompt</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {STARTERS[product].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setQ(st);
                  void run(st);
                }}
                className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] px-4 py-3 text-left text-[13px] text-[var(--fg-2)] transition-colors hover:border-[var(--line-3)] hover:text-[var(--fg-1)]"
              >
                {st}
                <ArrowRight className="h-3.5 w-3.5 flex-none text-[var(--fg-4)] transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {busy && !result ? (
        <div className="mt-6 grid gap-2" role="status" aria-label="Searching">
          {[0, 1, 2].map((i) => (
            <span key={i} className="n-skel h-14 w-full" />
          ))}
        </div>
      ) : null}

      {result ? (
        <div className="mt-7 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="n-eyebrow">Results for</p>
              <p className="mt-1 truncate text-[15px] font-medium text-[var(--fg-1)]">“{asked}”</p>
            </div>
            <p className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">
              {matched.toLocaleString("en-US")} match{matched === 1 ? "" : "es"}
              {searched != null ? ` · ${searched.toLocaleString("en-US")} records searched` : ""}
            </p>
          </div>

          <div className={product === "leads" ? "grid gap-4 lg:grid-cols-2" : "space-y-3"}>
            <Layer tone="fact" kicker="Stored evidence · not AI-written">
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--fg-1)]">{result.summary || "No deterministic summary was produced."}</p>
              {result.summaryKind ? <p className="n-mono mt-2 text-[10.5px] text-[var(--fg-4)]">{result.summaryKind}</p> : null}
            </Layer>
            {result.uncertainty ? (
              <Layer tone="warn" kicker="Unknown / uncertainty">
                <p className="text-[13px] leading-relaxed text-[#f3d79b]">{result.uncertainty}</p>
              </Layer>
            ) : null}
            {result.analysis ? <AiAnalysisPanel analysis={result.analysis} facts={result.evidenceFacts} /> : null}
          </div>

          {result.inventedRows ? <p className="n-notice n-notice--error">N0RO will not invent rows.</p> : null}
          {result.people?.premiumRequired ? <p className="n-notice">{result.people.note}</p> : null}

          {hits.length === 0 ? (
            <EmptyPanel icon={<Building2 className="h-4 w-4" />} title="No stored matches" body="The graph was searched. Nothing was invented to fill this view. Try a broader industry or a different country." />
          ) : product === "leads" ? (
            <LeadsTable hits={hits} actions={actions} />
          ) : (
            <div>
              <p className="n-eyebrow mb-3">Companies in this answer</p>
              <div className="grid gap-3 md:grid-cols-2">
                {hits.map((hit) => (
                  <CompanyCard key={hit.id} hit={hit} actions={actions} />
                ))}
              </div>
            </div>
          )}

          {result.brain ? (
            <details className="group rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-[12.5px] text-[var(--fg-3)]">
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                Research trace · {result.brain.STATUS} · {result.brain.objective}
              </summary>
              <ol className="n-mono mt-3 space-y-1 text-[11.5px] text-[var(--fg-3)]">
                {result.brain.executions.map((step, i) => (
                  <li key={`${step.stage}-${i}`}>
                    {String(i + 1).padStart(2, "0")} · {step.stage}: {step.status}
                    {step.errors.length ? ` · ${step.errors.join(", ")}` : ""}
                  </li>
                ))}
              </ol>
              {result.brain.errors.length ? <p className="mt-2 text-[12px] text-[#f3d79b]">Evidence gaps: {result.brain.errors.map((e) => e.code).join(" · ")}</p> : null}
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type Actions = {
  onOpen?: (hit: Hit) => void;
  onSave?: (hit: Hit) => void;
  onPeople?: (hit: Hit) => void;
  onWatch?: (hit: Hit) => void;
  onCampaign?: (hit: Hit) => void;
  onApi?: (hit: Hit) => void;
};

function Monogram({ name }: { name: string }) {
  return (
    <span className="grid h-8 w-8 flex-none place-items-center rounded-lg border border-[var(--line-2)] bg-[var(--ink-3)] text-[12px] font-semibold uppercase text-[var(--fg-2)]">
      {name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?"}
    </span>
  );
}

function HitDetail({ hit }: { hit: Hit }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div>
        <p className="n-eyebrow">Why it matched</p>
        <ul className="mt-2 space-y-1.5 text-[12.5px] text-[var(--fg-2)]">
          {hit.whyMatched.length ? hit.whyMatched.map((w) => <li key={w}>· {w}</li>) : <li className="text-[var(--fg-3)]">No match reasons recorded.</li>}
        </ul>
      </div>
      <div>
        <p className="n-eyebrow">Evidence</p>
        <ul className="n-mono mt-2 space-y-1.5 text-[11px] text-[var(--fg-3)]">
          {(hit.evidence ?? []).length ? (
            (hit.evidence ?? []).map((e, i) => (
              <li key={i}>
                <span className="text-[var(--fg-2)]">{e.sourceId}</span> · {e.externalId} · {e.observedAt.slice(0, 10)}
              </li>
            ))
          ) : (
            <li>Sources: {hit.sources.join(", ") || "none recorded"}</li>
          )}
        </ul>
        <p className="n-mono mt-2 text-[11px] text-[var(--fg-4)]">
          Verification: {hit.verificationStatus ?? "Unknown"} · Last checked: {hit.freshness ?? "Unknown"}
        </p>
      </div>
      <div>
        <p className="n-eyebrow">Uncertainty</p>
        <p className="mt-2 text-[12.5px] text-[#f3d79b]">
          {hit.uncertainty?.length ? hit.uncertainty.join(" · ") : "No issues recorded; absence of a recorded conflict does not prove agreement."}
        </p>
      </div>
    </div>
  );
}

function ActionButtons({ hit, actions }: { hit: Hit; actions: Actions }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {actions.onOpen ? (
        <button type="button" className="n-btn n-btn--secondary n-btn--sm" onClick={() => actions.onOpen!(hit)}>
          <Eye className="h-3.5 w-3.5" /> Open
        </button>
      ) : null}
      {actions.onSave ? (
        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onSave!(hit)}>
          <Bookmark className="h-3.5 w-3.5" /> Save to list
        </button>
      ) : null}
      {actions.onWatch ? (
        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onWatch!(hit)}>
          <Sparkles className="h-3.5 w-3.5" /> Watch
        </button>
      ) : null}
      {actions.onPeople ? (
        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onPeople!(hit)}>
          Find people
        </button>
      ) : null}
      {actions.onCampaign ? (
        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onCampaign!(hit)}>
          Create campaign
        </button>
      ) : null}
      {actions.onApi ? (
        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onApi!(hit)}>
          <CodeXml className="h-3.5 w-3.5" /> API request
        </button>
      ) : null}
    </div>
  );
}

function LeadsTable({ hits, actions }: { hits: Hit[]; actions: Actions }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="n-table-wrap">
      <table className="n-table min-w-[860px]">
        <thead>
          <tr>
            <th className="w-[26%]">Company</th>
            <th>Country</th>
            <th>Industry</th>
            <th className="w-[28%]">Why it qualified</th>
            <th>Confidence</th>
            <th>Sources</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {hits.map((hit) => {
            const isOpen = openId === hit.id;
            return (
              <Fragment key={hit.id}>
                <tr>
                  <td>
                    <button type="button" className="flex items-center gap-2.5 text-left" onClick={() => setOpenId(isOpen ? null : hit.id)} aria-expanded={isOpen}>
                      <Monogram name={hit.name} />
                      <span className="min-w-0">
                        <span className="n-cell-strong block truncate">{hit.name}</span>
                        <span className="n-mono block truncate text-[11px] text-[var(--fg-3)]">{hit.domain ?? "No domain recorded"}</span>
                      </span>
                    </button>
                  </td>
                  <td>{hit.country ?? <span className="text-[var(--fg-4)]">Unknown</span>}</td>
                  <td>{hit.industry ?? <span className="text-[var(--fg-4)]">Unknown</span>}</td>
                  <td className="text-[12.5px]">
                    {hit.whyMatched.slice(0, 2).join(" · ") || <span className="text-[var(--fg-4)]">—</span>}
                    {hit.whyMatched.length > 2 ? <span className="text-[var(--fg-4)]"> +{hit.whyMatched.length - 2}</span> : null}
                  </td>
                  <td>
                    <ConfidenceMeter value={hit.confidence} />
                  </td>
                  <td>
                    <span className="n-mono text-[11px]">{hit.sources.length ? hit.sources.slice(0, 2).join(", ") : "—"}</span>
                    {hit.sources.length > 2 ? <span className="n-mono text-[11px] text-[var(--fg-4)]"> +{hit.sources.length - 2}</span> : null}
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      {actions.onSave ? (
                        <button type="button" className="n-btn n-btn--ghost n-btn--sm" onClick={() => actions.onSave!(hit)} title="Save to list" aria-label={`Save ${hit.name} to list`}>
                          <Bookmark className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      <button type="button" className="n-btn n-btn--secondary n-btn--sm" onClick={() => setOpenId(isOpen ? null : hit.id)} aria-expanded={isOpen}>
                        Evidence <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                    </div>
                  </td>
                </tr>
                {isOpen ? (
                  <tr>
                    <td colSpan={7} className="bg-[var(--ink-1)]">
                      <div className="py-2">
                        <HitDetail hit={hit} />
                        <div className="mt-4 border-t border-[var(--line-1)] pt-3">
                          <ActionButtons hit={hit} actions={actions} />
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CompanyCard({ hit, actions }: { hit: Hit; actions: Actions }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="n-card flex flex-col p-4">
      <div className="flex items-start gap-3">
        <Monogram name={hit.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold">{hit.name}</p>
          <p className="n-mono truncate text-[11px] text-[var(--fg-3)]">
            {[hit.domain, hit.country, hit.industry].filter(Boolean).join(" · ") || "Identity fields not recorded"}
          </p>
        </div>
        <ConfidenceMeter value={hit.confidence} />
      </div>
      {hit.whyMatched.length ? <p className="mt-3 text-[12.5px] text-[var(--fg-2)]">{hit.whyMatched.join(" · ")}</p> : null}
      <p className="n-mono mt-3 text-[10.5px] text-[var(--fg-4)]">
        {hit.sources.join(", ") || "No sources"} · checked {hit.freshness ?? "unknown"}
      </p>
      {open ? (
        <div className="mt-4 border-t border-[var(--line-1)] pt-4">
          <HitDetail hit={hit} />
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-1)] pt-3">
        <ActionButtons hit={hit} actions={actions} />
        <button type="button" className="text-[12px] text-[var(--fg-3)] hover:text-[var(--fg-1)]" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide evidence" : "Show evidence"}
        </button>
      </div>
    </article>
  );
}
