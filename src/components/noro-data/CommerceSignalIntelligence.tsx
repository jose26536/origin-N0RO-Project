'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Radar, SlidersHorizontal } from 'lucide-react';
import { EmptyPanel, PageHeader, StatusBadge } from '@/components/n0ro/brand';
import { AuthGate } from './AuthGate';
import { AiAnalysisPanel, type AiAnalysisView } from './NoroAi';
import { OperatingBrief } from './OperatingBrief';
import type { Signal, WhyNow } from '@/lib/noro-data/commerce/intelligence/types';
import type { Explanation } from '@/lib/noro-data/commerce/intelligence/ai';
import type { AiAnalysis } from '@/lib/noro-data/ai/analyst';

const types = ['CATALOG_EXPANSION', 'CATALOG_CONTRACTION', 'PRODUCT_LAUNCH_ACTIVITY', 'PRICING_ACTIVITY', 'DISCOUNT_ACTIVITY', 'TECHNOLOGY_CHANGE', 'HIGH_CHANGE_ACTIVITY', 'STORE_ACTIVITY_ACCELERATION'];
const title = (s: string) => s.replaceAll('_', ' ').toLowerCase();

type ExplanationPayload = Explanation & { analysis?: AiAnalysis | { status: 'UNAVAILABLE'; label: string; reason: string } };

function toAnalysisView(analysis: ExplanationPayload['analysis']): AiAnalysisView | null {
  if (!analysis) return null;
  if (analysis.status === 'UNAVAILABLE') {
    const reason = analysis.reason;
    const known = ['ai_not_enabled', 'no_evidence', 'ai_daily_limit', 'ai_provider_error', 'intelligence_plan_required', 'ai_output_rejected'];
    return { status: 'UNAVAILABLE', label: analysis.label, reason: known.includes(reason) ? reason : 'ai_not_enabled' };
  }
  return {
    status: 'GENERATED',
    label: analysis.label,
    model: analysis.model,
    summary: analysis.summary,
    claims: analysis.claims,
    questions: analysis.questions,
    limitations: analysis.limitations,
  };
}

export function CommerceSignalIntelligence({ storeId, embedded = false, signalId }: { storeId?: string; embedded?: boolean; signalId?: string }) {
  if (embedded) return <Content storeId={storeId} embedded />;
  return (
    <section className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {signalId ? (
        <Link href="/commerce/signals" className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--fg-3)] hover:text-[var(--fg-1)]"><ArrowLeft className="h-3.5 w-3.5" /> All signals</Link>
      ) : null}
      <PageHeader
        product="commerce"
        eyebrow="E-commerce · Signals"
        title={signalId ? 'Signal evidence' : 'Store signals'}
        description="Verified changes from stored observations. First observations establish a baseline; they do not prove product launches. Revenue, sales, demand and buying intent remain unknown."
      />
      {!signalId ? <OperatingBrief product="commerce" /> : null}
      <AuthGate>
        <Content storeId={storeId} signalId={signalId} gated />
      </AuthGate>
    </section>
  );
}

function Content({ storeId, signalId, gated = false, embedded = false }: { storeId?: string; signalId?: string; gated?: boolean; embedded?: boolean }) {
  const [rows, setRows] = useState<(Signal & { storeLabel?: string; storeDomain?: string })[]>([]);
  const [detail, setDetail] = useState<{ signal: Signal; whyNow: WhyNow; events: unknown[]; history: Signal[] } | null>(null);
  const [explanation, setExplanation] = useState<ExplanationPayload | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [confidence, setConfidence] = useState('');
  const [severity, setSeverity] = useState('');
  const [sort, setSort] = useState('newest');

  useEffect(() => {
    const c = new AbortController();
    setBusy(true);
    setError('');
    const p = new URLSearchParams({ signalType: type, status, confidence, severity, sort, offset: String(offset) });
    if (storeId) p.set('storeId', storeId);
    fetch(`/api/v1/noro-data/commerce/signals${signalId ? '/' + encodeURIComponent(signalId) : '?' + p}`, { signal: c.signal })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw Error(b.error);
        if (signalId) setDetail(b.data);
        else {
          setRows(b.data.items);
          setTotal(b.data.total);
        }
      })
      .catch((e) => { if (!c.signal.aborted) setError(e.message); })
      .finally(() => { if (!c.signal.aborted) setBusy(false); });
    return () => c.abort();
  }, [storeId, signalId, type, status, confidence, severity, sort, offset]);

  async function explain(ai: boolean) {
    setError('');
    try {
      const headers: HeadersInit = ai ? { 'x-noro-ai-analysis': '1' } : {};
      const r = await fetch(`/api/v1/noro-data/commerce/signals/${signalId}/explanation`, { headers });
      const b = await r.json();
      if (!r.ok) throw Error(b.error);
      setExplanation(b.data as ExplanationPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unavailable');
    }
  }

  const select = (label: string, value: string, values: string[], change: (v: string) => void) => (
    <label className="flex items-center gap-2 text-[12px] text-[var(--fg-3)]">
      <span className="whitespace-nowrap">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => { change(e.target.value); setOffset(0); }} className="n-select !h-8 !w-auto !py-0 text-[12.5px] capitalize">
        {values.map((v) => <option key={v} value={v}>{v ? title(v) : 'All'}</option>)}
      </select>
    </label>
  );

  const analysisView = toAnalysisView(explanation?.analysis);
  const levelTone = (l: string) => (l === 'HIGH' ? '#2BD982' : l === 'MEDIUM' ? '#F5C96A' : '#7FB2FF');
  const when = (v?: string | null) => (v ? v.slice(0, 16).replace('T', ' ') : '—');

  const body = (
    <>
      {embedded ? <div><p className="n-eyebrow">Signals</p><h2 className="n-h3 mt-2">Recent signals for this store</h2></div> : null}
      {!gated && !signalId && !embedded ? <OperatingBrief product="commerce" /> : null}
      {error ? <p role="alert" className="n-notice n-notice--error">{error}</p> : null}
      {busy ? <div role="status" aria-label="Loading signals" className="grid gap-3">{[0, 1, 2].map((i) => <span key={i} className="n-skel h-24 w-full" />)}</div> : null}
      {!signalId && (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Signal type">
              {['', ...types].map((t) => (
                <button key={t || 'all'} type="button" data-active={type === t ? 'true' : 'false'} onClick={() => { setType(t); setOffset(0); }} className="n-chip cursor-pointer capitalize transition-colors data-[active=true]:border-[#C77DFF]/50 data-[active=true]:bg-[#C77DFF]/15 data-[active=true]:text-[var(--fg-1)]">
                  {t ? title(t) : 'All types'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--line-1)] pt-3">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--fg-4)]" />
              {select('Status', status, ['ACTIVE', 'EXPIRED', 'SUPERSEDED', 'ALL'], setStatus)}
              {select('Confidence', confidence, ['', 'LOW', 'MEDIUM', 'HIGH'], setConfidence)}
              {select('Severity', severity, ['', 'LOW', 'MEDIUM', 'HIGH'], setSeverity)}
              {select('Sort', sort, ['newest', 'confidence', 'severity', 'activity'], setSort)}
              <span className="n-mono ml-auto text-[11.5px] text-[var(--fg-3)]">{total.toLocaleString('en-US')} signals</span>
            </div>
          </div>
          {!busy && !error && !rows.length ? <EmptyPanel icon={<Radar className="h-4 w-4" />} title="No supported signals" body="More comparable stored history may be needed. Signals only appear when observations support them." /> : null}
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((s) => (
              <article key={s.signalId} className="n-card n-card--interactive flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/commerce/stores/${s.storeId}`} className="n-mono block truncate text-[11.5px] text-[#C77DFF] hover:underline">{s.storeLabel ?? s.storeDomain ?? 'Store identity unavailable'}</Link>
                    <h3 className="mt-1 text-[15.5px] font-semibold capitalize">{title(s.signalType)}</h3>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <ul className="mt-3 flex-1 space-y-1.5">
                  {s.explanationFacts.slice(0, 3).map((f) => <li key={f} className="flex gap-2 text-[13px] text-[var(--fg-2)]"><span className="mt-[7px] h-1 w-1 flex-none rounded-full bg-[var(--fg-4)]" />{f}</li>)}
                </ul>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line-1)] pt-3">
                  <StatusBadge status={s.confidence} label={`Confidence ${s.confidence.toLowerCase()}`} />
                  <span className="n-chip !h-5 gap-1.5 text-[10.5px]"><span className="h-1.5 w-1.5 rounded-full" style={{ background: levelTone(s.severity) }} />Severity {s.severity.toLowerCase()}</span>
                  <span className="n-mono text-[11px] text-[var(--fg-4)]">{when(s.windowStart)} → {when(s.windowEnd)}</span>
                  <Link href={`/commerce/signals/${s.signalId}`} className="n-link ml-auto inline-flex items-center gap-1 text-[12.5px]">Evidence <ArrowRight className="h-3 w-3" /></Link>
                </div>
              </article>
            ))}
          </div>
          {total > 50 ? (
            <div className="flex items-center gap-2">
              <button disabled={offset === 0 || busy} onClick={() => setOffset(Math.max(0, offset - 50))} className="n-btn n-btn--secondary n-btn--sm">Previous</button>
              <button disabled={offset + 50 >= total || busy} onClick={() => setOffset(offset + 50)} className="n-btn n-btn--secondary n-btn--sm">Next</button>
            </div>
          ) : null}
        </>
      )}
      {detail && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            <article className="n-card n-card--raised p-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detail.signal.status} />
                <StatusBadge status={detail.signal.confidence} label={`Confidence ${detail.signal.confidence.toLowerCase()}`} />
                <span className="n-chip !h-5 text-[10.5px]">Severity {detail.signal.severity.toLowerCase()} · calibration limited</span>
              </div>
              <h2 className="mt-4 text-[26px] font-semibold capitalize tracking-[-0.025em]">{title(detail.signal.signalType)}</h2>
              <p className="mt-2 text-[14px] text-[var(--fg-2)]">{detail.whyNow.headline}</p>
              <p className="n-eyebrow mt-6">What changed · why N0RO flagged it</p>
              <ul className="mt-3 space-y-2">
                {detail.signal.explanationFacts.map((f) => <li key={f} className="rounded-lg border border-[var(--line-1)] bg-[var(--ink-1)] px-3.5 py-2.5 text-[13px]">{f}</li>)}
              </ul>
            </article>

            <section className="n-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[13.5px] font-semibold">Explanation</p>
                  <p className="n-small mt-0.5">Deterministic, from stored facts. AI analysis is optional and uses 1 Intelligence ask.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void explain(false)} className="n-btn n-btn--secondary n-btn--sm">Explain this signal</button>
                  {explanation ? <button type="button" onClick={() => void explain(true)} className="n-btn n-btn--ghost n-btn--sm">Add AI analysis (1 ask)</button> : null}
                </div>
              </div>
              {explanation && (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-4" style={{ boxShadow: 'inset 2px 0 0 #2BD982' }}>
                    <p className="n-mono text-[10.5px] uppercase tracking-[0.12em] text-[#2BD982]">From stored facts · not AI-written</p>
                    <p className="mt-2 text-[13.5px] leading-relaxed">{explanation.summary}</p>
                    <p className="mt-2 text-[12.5px] text-[var(--fg-3)]">{explanation.confidenceExplanation}</p>
                  </div>
                  {explanation.recommendedQuestions.length ? <div><p className="n-eyebrow">Questions to ask</p><ul className="mt-2 space-y-1.5 text-[13px] text-[var(--fg-2)]">{explanation.recommendedQuestions.map((q) => <li key={q}>— {q}</li>)}</ul></div> : null}
                  {explanation.possibleActions.length ? <div><p className="n-eyebrow">Possible actions</p><ul className="mt-2 space-y-1.5 text-[13px] text-[var(--fg-2)]">{explanation.possibleActions.map((a) => <li key={a}>— {a}</li>)}</ul></div> : null}
                  {analysisView ? <AiAnalysisPanel analysis={analysisView} /> : null}
                </div>
              )}
            </section>

            <details className="n-panel p-5">
              <summary className="cursor-pointer text-[13.5px] font-semibold">Underlying events ({detail.events.length})</summary>
              <pre className="n-code mt-3 max-h-80 overflow-auto !whitespace-pre-wrap break-all">{JSON.stringify(detail.events, null, 2)}</pre>
            </details>
          </div>

          <aside className="space-y-4">
            <div className="n-panel p-5">
              <p className="n-eyebrow">Observation window</p>
              <p className="n-mono mt-3 text-[12.5px]">{when(detail.signal.windowStart)}</p>
              <p className="n-mono text-[12.5px] text-[var(--fg-3)]">→ {when(detail.signal.windowEnd)}</p>
              <p className="n-small mt-3">{detail.signal.validUntil ? `Valid until ${when(detail.signal.validUntil)}.` : 'No expiry interval has been calibrated.'} ACTIVE is a lifecycle status, not proof of current performance.</p>
            </div>
            <div className="n-panel p-5">
              <p className="n-eyebrow">Source evidence</p>
              <ul className="mt-3 space-y-1.5">
                {detail.signal.evidenceIds.map((id) => (
                  <li key={id}><a className="n-mono n-link break-all text-[11.5px]" href={`/api/v1/noro-data/commerce/evidence/${id}`} target="_blank" rel="noopener noreferrer">{id.slice(0, 16)}… ↗</a></li>
                ))}
              </ul>
            </div>
            <div className="n-panel p-5">
              <p className="n-eyebrow">Signal history</p>
              <ol className="n-timeline mt-4" style={{ ['--accent' as string]: '#C77DFF' }}>
                {detail.history.map((s) => (
                  <li key={s.signalId} className="n-timeline__item">
                    <span className="n-timeline__dot" />
                    <p className="text-[12.5px] font-medium">{s.status.toLowerCase()}</p>
                    <p className="n-mono text-[11px] text-[var(--fg-3)]">{when(s.createdAt)} · rule {s.ruleVersion}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="n-panel p-5">
              <p className="n-eyebrow">Limitations</p>
              <ul className="mt-3 space-y-1.5 text-[12.5px] text-[var(--fg-3)]">{detail.whyNow.limitations.map((l) => <li key={l}>— {l}</li>)}</ul>
            </div>
          </aside>
        </div>
      )}
    </>
  );

  return <div className="space-y-6">{body}</div>;
}
