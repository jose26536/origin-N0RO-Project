'use client';
import { useEffect, useState } from 'react';
export function CommerceDiscovery() {
  const [allowed, setAllowed] = useState(false); const [domain, setDomain] = useState(''); const [source, setSource] = useState('manual-operator-import'); const [result, setResult] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { const c = new AbortController(); fetch('/api/v1/noro-data/commerce/discovery', { signal: c.signal }).then(r => setAllowed(r.ok)).catch(() => {}); return () => c.abort(); }, []);
  async function submit(body: string, format: string) {
    setBusy(true); setResult('');
    try { const response = await fetch(`/api/v1/noro-data/commerce/discovery?format=${format}`, { method: 'POST', headers: { 'Content-Type': format === 'csv' ? 'text/csv' : 'application/json' }, body }); const json = await response.json(); setResult(response.ok ? JSON.stringify(json.data, null, 2) : json.error); } catch { setResult('Import unavailable'); } finally { setBusy(false); }
  }
  if (!allowed) return null;
  return <section className="space-y-3 rounded-xl border border-white/10 p-4"><h2 className="text-lg">Operator store import</h2><form className="flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); void submit(JSON.stringify({ domain, discovery_source: source, discovered_at: new Date().toISOString() }), 'manual'); }}><input required aria-label="Store domain" value={domain} onChange={e => setDomain(e.target.value)} placeholder="store.example" className="min-w-0 rounded-lg bg-white/5 p-3" /><input required aria-label="Discovery source" value={source} onChange={e => setSource(e.target.value)} className="min-w-0 rounded-lg bg-white/5 p-3" /><button disabled={busy}>Register store</button></form><label className="block text-sm">Import CSV or JSON<input type="file" accept=".csv,.json" disabled={busy} onChange={async e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 128000) { setResult('Import too large'); return; } await submit(await file.text(), file.name.endsWith('.csv') ? 'csv' : 'json'); }} className="mt-2 block max-w-full" /></label><p className="text-sm text-[#aaa6b8]">Columns: domain, discovery_source, discovered_at. Imports register stores; the enabled worker observes them.</p>{result && <pre role="status" className="overflow-auto whitespace-pre-wrap break-all text-xs">{result}</pre>}</section>;
}
