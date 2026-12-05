'use client';
import { useEffect, useState } from 'react';
import { FileUp, Plus } from 'lucide-react';
export function CommerceDiscovery() {
  const [allowed, setAllowed] = useState(false); const [domain, setDomain] = useState(''); const [source, setSource] = useState('manual-operator-import'); const [result, setResult] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { const c = new AbortController(); fetch('/api/v1/noro-data/commerce/discovery', { signal: c.signal }).then(r => setAllowed(r.ok)).catch(() => {}); return () => c.abort(); }, []);
  async function submit(body: string, format: string) {
    setBusy(true); setResult('');
    try { const response = await fetch(`/api/v1/noro-data/commerce/discovery?format=${format}`, { method: 'POST', headers: { 'Content-Type': format === 'csv' ? 'text/csv' : 'application/json' }, body }); const json = await response.json(); setResult(response.ok ? JSON.stringify(json.data, null, 2) : json.error); } catch { setResult('Import unavailable'); } finally { setBusy(false); }
  }
  if (!allowed) return null;
  return (
    <section className="n-panel">
      <div className="n-panel__head"><p className="n-panel__title">Register stores</p><span className="n-chip n-chip--mono !h-5">Operator</span></div>
      <div className="grid gap-6 p-5 lg:grid-cols-[1.3fr_1fr]">
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); void submit(JSON.stringify({ domain, discovery_source: source, discovered_at: new Date().toISOString() }), 'manual'); }}>
          <label className="block"><span className="n-label">Store domain</span><input required aria-label="Store domain" value={domain} onChange={e => setDomain(e.target.value)} placeholder="store.example" className="n-input mt-1.5" /></label>
          <label className="block"><span className="n-label">Discovery source</span><input required aria-label="Discovery source" value={source} onChange={e => setSource(e.target.value)} className="n-input n-mono mt-1.5" /></label>
          <button disabled={busy} className="n-btn n-btn--primary n-btn--sm"><Plus className="h-3.5 w-3.5" /> Register store</button>
        </form>
        <div>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line-2)] bg-[var(--ink-1)] px-4 py-8 text-center transition-colors hover:border-[var(--line-3)]">
            <FileUp className="h-5 w-5 text-[#C77DFF]" />
            <span className="text-[13px] font-medium">Import CSV or JSON</span>
            <span className="n-mono text-[11px] text-[var(--fg-4)]">domain, discovery_source, discovered_at · max 128 KB</span>
            <input type="file" accept=".csv,.json" disabled={busy} className="sr-only" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 128000) { setResult('Import too large'); return; } await submit(await file.text(), file.name.endsWith('.csv') ? 'csv' : 'json'); }} />
          </label>
          <p className="n-small mt-3">Imports register stores; the enabled worker observes them on its schedule.</p>
        </div>
      </div>
      {result ? <pre role="status" className="n-code mx-5 mb-5 max-h-72 overflow-auto !whitespace-pre-wrap break-all">{result}</pre> : null}
    </section>
  );
}
