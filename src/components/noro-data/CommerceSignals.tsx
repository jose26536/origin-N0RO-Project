'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGate } from './AuthGate';
import { CommerceSignalIntelligence } from './CommerceSignalIntelligence';
type Signal = { id: string; storeId: string; entityId: string; eventType: string; detectedAt: string; beforeObservationId: string | null; afterObservationId: string; previousValue: unknown; newValue: unknown; evidenceIds: string[]; ruleId: string; ruleVersion: string };
export function CommerceSignals({ storeId, embedded = false }: { storeId?: string; embedded?: boolean }) {
  return (
    <>
      <CommerceSignalIntelligence storeId={storeId} embedded={embedded} />
      <details className={embedded ? 'n-panel p-5' : 'mx-auto mb-10 w-full max-w-[1320px] px-4 sm:px-8'}>
        <summary className="cursor-pointer text-[13px] font-semibold text-[var(--fg-2)]">Observed changes (legacy event history)</summary>
        <div className="mt-4">{embedded ? <Signals storeId={storeId} embedded /> : <AuthGate><Signals /></AuthGate>}</div>
      </details>
    </>
  );
}
function Signals({ storeId, embedded }: { storeId?: string; embedded?: boolean }) {
  const [rows, setRows] = useState<Signal[]>([]); const [type, setType] = useState(''); const [offset, setOffset] = useState(0);
  const reqKey = `${type}|${offset}|${storeId ?? ''}`; const [settled, setSettled] = useState<{ key: string; error: string } | null>(null);
  const busy = settled?.key !== reqKey; const error = settled?.key === reqKey ? settled.error : '';
  useEffect(() => { const c = new AbortController(); const params = new URLSearchParams({ type, offset: String(offset) }); if (storeId) params.set('storeId', storeId); fetch(`/api/v1/noro-data/commerce/signals?legacyEvents=true&${params}`, { signal: c.signal }).then(async r => { const body = await r.json(); if (!r.ok) throw new Error(body.error); setRows(body.data); setSettled({ key: reqKey, error: '' }); }).catch(e => { if (!c.signal.aborted) setSettled({ key: reqKey, error: e.message }); }); return () => c.abort(); }, [reqKey, type, offset, storeId]);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="n-small max-w-2xl">Deterministic changes from stored observations, with source evidence. First observations establish a baseline; they do not prove a product launch.</p>
        <select aria-label="Signal type" value={type} onChange={e => { setType(e.target.value); setOffset(0); }} className="n-select !w-auto"><option value="">All changes</option><option value="FIRST_OBSERVED_PRODUCT">First observed product</option><option value="NEW_PRODUCT">New product</option><option value="PRICE_CHANGE">Price change</option><option value="PRICE_DROP">Price drop</option></select>
      </div>
      {error ? <p role="alert" className="n-notice n-notice--error">{error}</p> : null}
      {busy ? <span role="status" aria-label="Loading changes" className="n-skel block h-16 w-full" /> : null}
      {!busy && !error && !rows.length ? <p className="n-small">No changes observed yet.</p> : null}
      {rows.length ? (
        <div className="n-table-wrap">
          <table className="n-table min-w-[720px]">
            <thead><tr><th>Change</th><th>Detected</th><th>Product</th><th>Rule</th><th>Evidence</th></tr></thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id}>
                  <td className="n-cell-strong capitalize">{row.eventType.toLowerCase().replaceAll('_', ' ')}</td>
                  <td className="n-mono text-[12px]">{row.detectedAt.slice(0, 16).replace('T', ' ')}</td>
                  <td><Link href={`/commerce/products/${row.entityId}`} className="n-link text-[12.5px]">View product</Link></td>
                  <td className="n-mono text-[11.5px] text-[var(--fg-3)]">{row.ruleId} v{row.ruleVersion}</td>
                  <td>
                    <details>
                      <summary className="cursor-pointer text-[12px] text-[var(--fg-3)]">{row.evidenceIds.length} source{row.evidenceIds.length === 1 ? '' : 's'}</summary>
                      <pre className="n-code mt-2 max-h-48 max-w-[360px] overflow-auto !whitespace-pre-wrap break-all">{JSON.stringify({ before: row.previousValue, after: row.newValue }, null, 2)}</pre>
                      {row.evidenceIds.map(id => <a key={id} href={`/api/v1/noro-data/commerce/evidence/${id}`} target="_blank" rel="noopener noreferrer" className="n-link mr-3 text-[12px]">Source evidence ↗</a>)}
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!embedded && (offset > 0 || rows.length >= 50) ? (
        <nav className="flex items-center gap-2"><button disabled={busy || !offset} onClick={() => setOffset(o => Math.max(0, o - 50))} className="n-btn n-btn--secondary n-btn--sm">Previous</button><span className="n-mono text-[12px] text-[var(--fg-3)]">Page {offset / 50 + 1}</span><button disabled={busy || rows.length < 50 || offset >= 10000} onClick={() => setOffset(o => o + 50)} className="n-btn n-btn--secondary n-btn--sm">Next</button></nav>
      ) : null}
    </section>
  );
}
