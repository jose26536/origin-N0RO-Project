'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Kpi, StatusBadge } from '@/components/n0ro/brand';
import { useNoroSessionOptional } from './session';

type StoreRow = { id: string; name?: string; domain?: string; lastObservedAt?: string; monitoringStatus?: string; current?: { products?: unknown[]; observedAt?: string } };
type SignalRow = { signalId: string; storeId: string; signalType: string; status: string; confidence: string; windowEnd: string; storeLabel?: string; storeDomain?: string };
const base = '/api/v1/noro-data/commerce';
const when = (v?: string) => (v ? v.slice(0, 16).replace('T', ' ') : '—');

/** Live overview from the account's own stored observations. Renders nothing it cannot load. */
export function CommerceOverview() {
  const session = useNoroSessionOptional();
  const signedIn = Boolean(session?.snap);
  const [stores, setStores] = useState<StoreRow[] | null>(null);
  const [signals, setSignals] = useState<{ items: SignalRow[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    const c = new AbortController();
    Promise.all([
      fetch(`${base}/stores?q=&sort=title&offset=0`, { signal: c.signal }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error); return b.data as StoreRow[]; }),
      fetch(`${base}/signals?signalType=&status=ACTIVE&confidence=&severity=&sort=newest&offset=0`, { signal: c.signal }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error); return b.data as { items: SignalRow[]; total: number }; }),
    ]).then(([s, g]) => { setStores(s); setSignals(g); }).catch(() => { if (!c.signal.aborted) setFailed(true); });
    return () => c.abort();
  }, [signedIn]);

  if (!signedIn) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)] px-5 py-4">
        <p className="text-[13px] text-[var(--fg-2)]">Sign in to see your monitored stores, observed products and active signals here.</p>
        <Link href="/data?returnTo=/commerce" className="n-btn n-btn--light n-btn--sm">Sign in</Link>
      </div>
    );
  }
  if (failed) return <p className="n-notice n-notice--warn">Store intelligence is unavailable right now. Nothing is shown rather than estimated.</p>;
  if (!stores || !signals) return <div className="grid gap-3 sm:grid-cols-3" role="status" aria-label="Loading overview">{[0, 1, 2].map(i => <span key={i} className="n-skel h-[104px]" />)}</div>;

  const products = stores.reduce((n, s) => n + (s.current?.products?.length ?? 0), 0);
  const capped = stores.length >= 50;
  return (
    <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Monitored stores" value={`${stores.length}${capped ? '+' : ''}`} hint={capped ? 'First page of results' : 'Registered and observed'} />
        <Kpi label="Observed products" value={`${products.toLocaleString('en-US')}${capped ? '+' : ''}`} hint="In stored catalogs on this page" />
        <Kpi label="Active signals" value={signals.total.toLocaleString('en-US')} hint="Lifecycle status ACTIVE" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="n-panel">
          <div className="n-panel__head"><p className="n-panel__title">Stores</p><Link href="/commerce/stores" className="n-link text-[12px]">All stores</Link></div>
          {stores.length ? (
            <ul className="divide-y divide-[var(--line-1)]">
              {stores.slice(0, 6).map(s => (
                <li key={s.id}><Link href={`/commerce/stores/${s.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.02]">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{s.name ?? s.domain}</span><span className="n-mono block truncate text-[11px] text-[var(--fg-3)]">{s.domain}</span></span>
                  <span className="n-mono text-[11px] text-[var(--fg-4)]">{when(s.lastObservedAt ?? s.current?.observedAt)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--fg-4)]" />
                </Link></li>
              ))}
            </ul>
          ) : <p className="n-small p-5">No stores observed yet. Stores appear here once registered and observed.</p>}
        </div>
        <div className="n-panel">
          <div className="n-panel__head"><p className="n-panel__title">Latest active signals</p><Link href="/commerce/signals" className="n-link text-[12px]">All signals</Link></div>
          {signals.items.length ? (
            <ul className="divide-y divide-[var(--line-1)]">
              {signals.items.slice(0, 6).map(s => (
                <li key={s.signalId}><Link href={`/commerce/signals/${s.signalId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.02]">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium capitalize">{s.signalType.replaceAll('_', ' ').toLowerCase()}</span><span className="n-mono block truncate text-[11px] text-[var(--fg-3)]">{s.storeLabel ?? s.storeDomain ?? 'Store identity unavailable'}</span></span>
                  <StatusBadge status={s.confidence} />
                </Link></li>
              ))}
            </ul>
          ) : <p className="n-small p-5">No supported signals yet. Signals need comparable stored history.</p>}
        </div>
      </div>
    </section>
  );
}
