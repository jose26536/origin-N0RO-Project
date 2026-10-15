'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGate } from './AuthGate';
import { AiAnalysisPanel, type AiAnalysisView } from './NoroAi';
import { AiNativeWorkflow } from './AiNativeWorkflow';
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
  if (embedded) return <Content storeId={storeId} />;
  return (
    <section className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      {!signalId ? <AiNativeWorkflow product="commerce" /> : null}
      <AuthGate>
        <Content storeId={storeId} signalId={signalId} gated />
      </AuthGate>
    </section>
  );
}

function Content({ storeId, signalId, gated = false }: { storeId?: string; signalId?: string; gated?: boolean }) {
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
    <label className="text-sm">{label}
      <select aria-label={label} value={value} onChange={(e) => { change(e.target.value); setOffset(0); }} className="ml-2 rounded-lg border border-white/15 bg-[#11101a] p-2">
        {values.map((v) => <option key={v} value={v}>{v ? title(v) : 'All'}</option>)}
      </select>
    </label>
  );

  const analysisView = toAnalysisView(explanation?.analysis);

  const body = (
    <>
      <nav className="flex flex-wrap gap-5 text-sm"><Link href="/commerce">Commerce</Link><Link href="/commerce/stores">Stores</Link><Link href="/commerce/products">Products</Link><Link href="/commerce/signals">Signals</Link></nav>
      <h1 className="text-3xl font-semibold">Evidence-backed intelligence</h1>
      <p className="text-sm text-[#aaa6b8]">Verified changes from stored observations. First observations establish a baseline; they do not prove product launches. Revenue, sales, demand and buying intent remain unknown. Severity and lifecycle calibration are limited; ACTIVE is a lifecycle status, not proof of current performance.</p>
      {!gated && !signalId ? <AiNativeWorkflow product="commerce" /> : null}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Loading…</p>}
      {!signalId && (
        <>
          <div className="flex flex-wrap gap-4">
            {select('Signal type', type, ['', ...types], setType)}
            {select('Status', status, ['ACTIVE', 'EXPIRED', 'SUPERSEDED', 'ALL'], setStatus)}
            {select('Confidence', confidence, ['', 'LOW', 'MEDIUM', 'HIGH'], setConfidence)}
            {select('Severity', severity, ['', 'LOW', 'MEDIUM', 'HIGH'], setSeverity)}
            {select('Sort', sort, ['newest', 'confidence', 'severity', 'activity'], setSort)}
          </div>
          {!busy && !error && !rows.length && <p>No supported signals. More comparable stored history may be needed.</p>}
          {rows.map((s) => (
            <article key={s.signalId} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <Link href={`/commerce/stores/${s.storeId}`} className="text-[#a890ff]">{s.storeLabel ?? s.storeDomain ?? 'Store identity unavailable'}</Link>
              <h2 className="text-lg font-semibold">{title(s.signalType)}</h2>
              <p>{s.status} · Confidence {s.confidence} · Severity {s.severity}</p>
              {s.explanationFacts.map((f) => <p key={f}>{f}</p>)}
              <p className="text-sm text-[#aaa6b8]">Observed {s.windowStart} → {s.windowEnd}</p>
              <Link href={`/commerce/signals/${s.signalId}`} className="text-[#a890ff] underline">View evidence and explanation</Link>
            </article>
          ))}
          <div className="flex gap-5">
            <button disabled={offset === 0 || busy} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</button>
            <span>{total} signals</span>
            <button disabled={offset + 50 >= total || busy} onClick={() => setOffset(offset + 50)}>Next</button>
          </div>
        </>
      )}
      {detail && (
        <article className="space-y-6 rounded-2xl border border-white/10 p-6">
          <h2 className="text-2xl">{title(detail.signal.signalType)} — {detail.signal.status}</h2>
          <h3>What changed / Why N0RO flagged it</h3>
          {detail.signal.explanationFacts.map((f) => <p key={f}>{f}</p>)}
          <h3>Why now</h3>
          <p>{detail.whyNow.headline}</p>
          <p>Window: {detail.signal.windowStart} → {detail.signal.windowEnd}</p>
          <p>Confidence: {detail.signal.confidence} · Severity: {detail.signal.severity}</p>
          <p>Severity calibration: LIMITED. Lifecycle calibration required; {detail.signal.validUntil ? `valid until ${detail.signal.validUntil}` : 'no expiry interval has been calibrated.'}</p>
          <h3>Evidence</h3>
          {detail.signal.evidenceIds.map((id) => (
            <a key={id} className="mr-4 break-all text-[#a890ff] underline" href={`/api/v1/noro-data/commerce/evidence/${id}`} target="_blank" rel="noopener noreferrer">{id.slice(0, 16)}</a>
          ))}
          <h3>Timeline</h3>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(detail.events, null, 2)}</pre>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => void explain(false)} className="rounded-xl border border-[#a890ff]/40 px-4 py-2">Explain this signal</button>
            {explanation ? (
              <button type="button" onClick={() => void explain(true)} className="rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-violet-100">
                Add AI analysis (1 Intelligence ask)
              </button>
            ) : null}
          </div>
          {explanation && (
            <>
              <h3>Explanation — deterministic, from stored facts (not AI-written)</h3>
              <p>{explanation.summary}</p>
              <p>{explanation.confidenceExplanation}</p>
              {explanation.recommendedQuestions.map((q) => <p key={q}>{q}</p>)}
              {explanation.possibleActions.map((a) => <p key={a}>{a}</p>)}
              {analysisView ? <AiAnalysisPanel analysis={analysisView} /> : null}
            </>
          )}
          <h3>Limitations</h3>
          {detail.whyNow.limitations.map((l) => <p key={l}>{l}</p>)}
          <h3>Signal history</h3>
          {detail.history.map((s) => <p key={s.signalId}>{s.status} · {s.createdAt} · {s.ruleVersion}</p>)}
        </article>
      )}
    </>
  );

  if (gated) return <div className="space-y-6">{body}</div>;
  return <section className="mx-auto max-w-6xl space-y-6 px-5 py-10">{body}</section>;
}
