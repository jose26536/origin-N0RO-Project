'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/noro-data/commerce/types';
type Observation = { id: string; observedAt: string; value: Product; evidenceIds: string[]; reliability: string };

function PriceChart({ rows }: { rows: Observation[] }) {
  const points = useMemo(() => {
    const priced = rows.filter(r => r.value.price !== null && r.value.currency && Number.isFinite(Number(r.value.price)));
    const currencies = new Set(priced.map(r => r.value.currency));
    if (currencies.size !== 1 || priced.length < 2) return null;
    return { currency: [...currencies][0]!, pts: priced.map(r => ({ t: Date.parse(r.observedAt), p: Number(r.value.price), at: r.observedAt })).sort((a, b) => a.t - b.t) };
  }, [rows]);
  if (!points) return <p className="n-small px-5 pb-5">A chart appears once two or more observations share one confirmed currency. Observations are listed below.</p>;
  const W = 720, H = 210, P = { l: 58, r: 16, t: 16, b: 32 };
  const ts = points.pts.map(p => p.t), ps = points.pts.map(p => p.p);
  const t0 = Math.min(...ts), t1 = Math.max(...ts) || t0 + 1;
  let p0 = Math.min(...ps), p1 = Math.max(...ps); if (p0 === p1) { p0 -= 1; p1 += 1; }
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (p: number) => P.t + (1 - (p - p0) / (p1 - p0)) * (H - P.t - P.b);
  // Prices are step functions between observations: draw a stepped line.
  let d = '';
  points.pts.forEach((pt, i) => { d += i === 0 ? `M${x(pt.t)},${y(pt.p)}` : `H${x(pt.t)}V${y(pt.p)}`; });
  const ticks = [p0, (p0 + p1) / 2, p1];
  return (
    <div className="px-5 pb-5">
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`Observed price history in ${points.currency}`}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="12.5" fill="#6B6F86" fontFamily="var(--font-geist-mono)">{t.toFixed(2)}</text>
          </g>
        ))}
        <path d={`${d}V${H - P.b}H${x(points.pts[0].t)}Z`} fill="url(#ph)" opacity="0.5" />
        <defs><linearGradient id="ph" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#C77DFF" stopOpacity="0.35" /><stop offset="1" stopColor="#C77DFF" stopOpacity="0" /></linearGradient></defs>
        <path d={d} fill="none" stroke="#C77DFF" strokeWidth="1.75" />
        {points.pts.map(pt => <circle key={pt.at} cx={x(pt.t)} cy={y(pt.p)} r="3" fill="#0B0D16" stroke="#C77DFF" strokeWidth="1.5"><title>{`${pt.at.slice(0, 16).replace('T', ' ')} · ${pt.p} ${points.currency}`}</title></circle>)}
        <text x={P.l} y={H - 8} fontSize="12.5" fill="#6B6F86" fontFamily="var(--font-geist-mono)">{new Date(t0).toISOString().slice(0, 10)}</text>
        <text x={W - P.r} y={H - 8} textAnchor="end" fontSize="12.5" fill="#6B6F86" fontFamily="var(--font-geist-mono)">{new Date(t1).toISOString().slice(0, 10)}</text>
      </svg>
      </div>
      <p className="n-mono mt-2 text-[10.5px] text-[var(--fg-4)]">Lowest variant price per stored observation · {points.currency} · step line between observations, no interpolation</p>
    </div>
  );
}

export function CommerceProductHistory({ id }: { id: string }) {
  const [rows, setRows] = useState<Observation[]>([]); const [error, setError] = useState(''); const [offset, setOffset] = useState(0);
  useEffect(() => { const c = new AbortController(); setError(''); fetch(`/api/v1/noro-data/commerce/observations/${id}?offset=${offset}`, { signal: c.signal }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error); setRows(b.data); }).catch(e => { if (!c.signal.aborted) setError(e.message); }); return () => c.abort(); }, [id, offset]);
  return (
    <section className="n-panel">
      <div className="n-panel__head">
        <p className="n-panel__title">Price and product history</p>
        {rows.length ? <span className="n-mono text-[11px] text-[var(--fg-3)]">{rows.at(-1)!.observedAt.slice(0, 10)} → {rows[0].observedAt.slice(0, 10)}</span> : null}
      </div>
      {error ? <p role="alert" className="n-notice n-notice--error m-5">{error}</p> : null}
      {!error && !rows.length ? <p className="n-small p-5">No stored product observations yet.</p> : null}
      {rows.length ? <div className="pt-4"><PriceChart rows={rows} /></div> : null}
      {rows.length ? (
        <ul className="divide-y divide-[var(--line-1)] border-t border-[var(--line-1)]">
          {rows.map(row => (
            <li key={row.id}>
              <details className="group px-5 py-3">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                  <span className="n-mono text-[var(--fg-3)]">{row.observedAt.slice(0, 16).replace('T', ' ')}</span>
                  <span className="n-mono font-medium">{row.value.price !== null && row.value.currency ? `${row.value.price} ${row.value.currency}` : 'Price unavailable'}</span>
                  <span className="n-chip !h-5 text-[10.5px]">{row.reliability}</span>
                  <span className="ml-auto flex gap-3">{row.evidenceIds.map(eid => <a key={eid} href={`/api/v1/noro-data/commerce/evidence/${eid}`} target="_blank" rel="noopener noreferrer" className="n-link text-[12px]">Source evidence ↗</a>)}</span>
                </summary>
                <pre className="n-code mt-3 max-h-64 overflow-auto !whitespace-pre-wrap break-all">{JSON.stringify(row.value, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
      {(offset > 0 || rows.length >= 50) ? (
        <div className="flex gap-2 border-t border-[var(--line-1)] p-4">
          <button disabled={!offset} onClick={() => setOffset(o => Math.max(0, o - 50))} className="n-btn n-btn--secondary n-btn--sm">Newer observations</button>
          <button disabled={rows.length < 50 || offset >= 10000} onClick={() => setOffset(o => o + 50)} className="n-btn n-btn--secondary n-btn--sm">Older observations</button>
        </div>
      ) : null}
    </section>
  );
}
