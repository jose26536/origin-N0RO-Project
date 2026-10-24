import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { assertPublicHttpUrl } from '../ssrf';
import { PublicAccessPolicy, AccessBlocked, assertNoAccessChallenge } from './access-policy';
import { normalizeStoreDomain } from './identity';
import { StoreRegistry, type DiscoveryRow, type Detection } from './registry';
export interface StoreDiscoveryProvider { readonly id: string; detect(domain: string): Promise<Detection> }
const rowSchema = z.object({ domain: z.string().min(1).max(2048), discovery_source: z.string().trim().min(1).max(200), discovered_at: z.iso.datetime({ offset: true }) }).strict();
function csvRows(body: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '"') { if (quoted && body[i+1] === '"') { cell += '"'; i++; } else if (quoted || !cell) quoted = !quoted; else throw new Error('Invalid CSV quoting'); }
    else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(cell); cell = '';
      if (c !== ',') { if (c === '\r' && body[i+1] === '\n') i++; if (row.some(v => v.trim())) rows.push(row); row = []; }
    } else cell += c;
  }
  if (quoted) throw new Error('Invalid CSV quoting');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export function parseDiscovery(body: string, format: 'csv' | 'json' | 'manual', now = new Date()): DiscoveryRow[] {
  if (Buffer.byteLength(body) > 128000) throw new Error('Import too large');
  let input: unknown;
  if (format === 'csv') {
    const rows = csvRows(body.replace(/^\uFEFF/, '')); const header = rows.shift()?.map(h => h.trim());
    if (!header || header.length !== 3 || new Set(header).size !== 3 || !['domain','discovery_source','discovered_at'].every(h => header.includes(h))) throw new Error('Invalid CSV header');
    input = rows.map(r => { if (r.length !== 3) throw new Error('Invalid CSV row'); return Object.fromEntries(header.map((h,i) => [h, r[i].trim()])); });
  } else { input = JSON.parse(body); if (format === 'manual') input = [input]; }
  const parsed = z.array(rowSchema).min(1).max(100).parse(input);
  return parsed.map(row => { if (Date.parse(row.discovered_at) > now.getTime()) throw new Error('Invalid future discovery time'); return { ...row, domain: normalizeStoreDomain(row.domain) }; });
}
export class ShopifyImportDetection implements StoreDiscoveryProvider {
  readonly id = 'shopify-public-import-v0';
  private access: PublicAccessPolicy;
  private gate: Promise<void> = Promise.resolve(); private last = 0;
  constructor(private fetcher: typeof fetch = fetch, private validate = assertPublicHttpUrl, private pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))) { this.access = new PublicAccessPolicy(fetcher, validate); }
  async detect(domain: string): Promise<Detection> {
    domain = normalizeStoreDomain(domain); let url = `https://${domain}`;
    for (let redirect = 0; redirect < 5; redirect++) {
      await this.validate(url); await this.access.assert(url);
      let response: Response | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        const turn = this.gate.then(async () => { await this.pause(Math.max(0, 250 - (Date.now() - this.last))); this.last = Date.now(); }); this.gate = turn.catch(() => {}); await turn;
        try { response = await this.fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'N0roCommerce/1.0' } }); }
        catch (e) { if (attempt === 2) throw e; await this.pause(500 * 2 ** attempt); continue; }
        if (![429,502,503,504].includes(response.status) || attempt === 2) break;
        await response.body?.cancel(); await this.pause(500 * 2 ** attempt);
      }
      if (!response) throw new Error('Public detection unavailable');
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location) throw new AccessBlocked(); url = new URL(location, url).href;
        if (new URL(url).protocol !== 'https:' || normalizeStoreDomain(url) !== domain) throw new AccessBlocked(); continue;
      }
      if (!response.ok) { await response.body?.cancel(); throw new AccessBlocked(); }
      const reader = response.body?.getReader(); const parts: Uint8Array[] = []; let size = 0;
      if (reader) while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 2000000) { await reader.cancel(); throw new Error('Detection source too large'); } parts.push(part.value); }
      const body = Buffer.concat(parts).toString('utf8'); assertNoAccessChallenge(body);
      const headers = Object.fromEntries([...response.headers].filter(([key]) => /^x-shop(id|ify)/i.test(key)));
      const hasEvidence = Object.keys(headers).length > 0 || /cdn\.shopify\.com\//i.test(body) || /Shopify\.shop\s*=\s*["'][a-z0-9-]+\.myshopify\.com/i.test(body) || /<meta\b[^>]*name=["']shopify/i.test(body);
      if (!hasEvidence) throw new Error('Shopify detection not supported by evidence');
      const raw = JSON.stringify({ status: response.status, headers, html: body });
      const evidence = { id: randomUUID(), url, fetchedAt: new Date().toISOString(), sha256: createHash('sha256').update(raw).digest('hex'), body: raw, contentType: 'application/json' };
      return { platform: 'shopify', provider: 'shopify-storefront-public', evidence: [evidence, ...this.access.evidence().map(e => ({ ...e, id: randomUUID() }))], method: 'PUBLIC_SHOPIFY_HEADER_OR_HTML_EVIDENCE' };
    }
    throw new AccessBlocked();
  }
}
export async function importStores(accountId: string, rows: DiscoveryRow[], provider: StoreDiscoveryProvider, registry: StoreRegistry) {
  const results: { domain: string; status: string; storeId?: string }[] = [];
  const started = Date.now();
  for (const row of rows) {
    if (Date.now() - started > 240000) { results.push({ domain: row.domain, status: 'NOT_ATTEMPTED_TIME_BUDGET' }); continue; }
    try { const result = await registry.register(accountId, row, await provider.detect(row.domain)); results.push({ domain: row.domain, status: result.created ? 'REGISTERED' : result.activated ? 'MONITORING_ACTIVATED' : 'ALREADY_REGISTERED', storeId: result.store.id }); }
    catch { results.push({ domain: row.domain, status: 'NOT_REGISTERED_DETECTION_FAILED' }); }
  }
  return results;
}
