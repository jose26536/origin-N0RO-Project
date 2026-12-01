import { parseDiscovery, importStores, type StoreDiscoveryProvider } from './discovery';
import type { StoreRegistry } from './registry';
import { sameSiteRequest } from '../billing-origin';
export type DiscoveryDependencies = { account(request: Request): Promise<string | null>; operator(request: Request): Promise<boolean>; rateLimit(account: string): Promise<boolean>; provider: StoreDiscoveryProvider; registry: StoreRegistry };
export async function discoveryHttp(request: Request, deps: DiscoveryDependencies) {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
  try {
    const account = await deps.account(request); if (!account) return reply({ error: 'Authentication required' }, 401);
    if (!await deps.operator(request)) return reply({ error: 'Operator authorization required' }, 403);
    if (request.method === 'GET') return reply({ data: { enabled: true, formats: ['csv','json','manual'] } });
    if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    if (!sameSiteRequest(request)) return reply({ error: 'Same-origin request required' }, 403);
    if (await deps.rateLimit(account)) return reply({ error: 'Rate limit exceeded' }, 429);
    const reader = request.body?.getReader(); let bytes = 0; const chunks: Uint8Array[] = [];
    if (reader) while (true) { const chunk = await reader.read(); if (chunk.done) break; bytes += chunk.value.length; if (bytes > 128000) { await reader.cancel(); return reply({ error: 'Import too large' }, 413); } chunks.push(chunk.value); }
    const format = new URL(request.url).searchParams.get('format') ?? 'manual';
    if (!['csv','json','manual'].includes(format)) return reply({ error: 'Invalid format' }, 400);
    let rows; try { rows = parseDiscovery(Buffer.concat(chunks).toString('utf8'), format as 'csv' | 'json' | 'manual'); } catch { return reply({ error: 'Invalid discovery import' }, 400); }
    return reply({ data: await importStores(account, rows, deps.provider, deps.registry) }, 201);
  } catch { return reply({ error: 'Discovery temporarily unavailable' }, 503); }
}
