import type { Catalog, CommerceProvider } from './types';
import { resolveRequestId } from '../http';
export type CommerceDependencies = {
  authenticate(request: Request): Promise<string | null>;
  rateLimit(account: string, write: boolean): Promise<boolean>;
  provider: CommerceProvider;
  intelligenceQuery?(account:string,path:string[],params:URLSearchParams):Promise<unknown>;
  repository: { observe?(account: string, url: string, refresh: boolean): Promise<unknown>; ingest(account: string, catalog: Catalog): Promise<unknown>; query(account: string, resource: string, id: string | undefined, search: URLSearchParams): Promise<unknown> };
};
export async function commerceHttp(request: Request, path: string[], deps: CommerceDependencies): Promise<Response> {
  const requestId = resolveRequestId(request.headers.get('x-request-id'));
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Request-Id': requestId } });
  let account: string | null;
  try { account = await deps.authenticate(request); }
  catch { return reply({ error: 'Authentication temporarily unavailable' }, 503); }
  if (!account) return reply({ error: 'Authentication required' }, 401);
  const [resource, id] = path;
  const intelligence = !!deps.intelligenceQuery && new URL(request.url).searchParams.get('legacyEvents') !== 'true' && request.method === 'GET' && ((resource === 'signals' && path.length <= 3 && (!path[2] || ['evidence','explanation'].includes(path[2]))) || (['stores','companies'].includes(resource) && path.length === 3 && path[2] === 'signals'));
  if (!intelligence && (path.length > 2 || !['stores', 'products', 'snapshots', 'evidence', 'observations', 'signals', 'discovery-evidence'].includes(resource))) return reply({ error: 'Not found' }, 404);
  const write = request.method === 'POST';
  try {
    if (await deps.rateLimit(account, write)) return reply({ error: 'Rate limit exceeded' }, 429);
    if (request.method === 'GET') {
      const data = intelligence ? await deps.intelligenceQuery!(account,path,new URL(request.url).searchParams) : await deps.repository.query(account, resource, id, new URL(request.url).searchParams);
      return data === null ? reply({ error: 'Not found' }, 404) : reply({ data });
    }
    if (!write || resource !== 'stores' || id) return reply({ error: 'Method not allowed' }, 405);
    const origin = request.headers.get('origin');
    if (!request.headers.has('authorization') && origin !== new URL(request.url).origin) return reply({ error: 'Same-origin request required' }, 403);
    const reader = request.body?.getReader(); const parts: Uint8Array[] = []; let size = 0;
    if (reader) while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 4096) { await reader.cancel(); return reply({ error: 'Request too large' }, 413); } parts.push(chunk.value); }
    let input;
    try { input = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply({ error: 'Invalid JSON' }, 400); }
    if (!input || typeof input !== 'object' || typeof input.url !== 'string' || input.url.length > 2048 || (input.refresh !== undefined && typeof input.refresh !== 'boolean')) return reply({ error: 'Invalid ingestion request' }, 400);
    if (deps.repository.observe) return reply({ data: await deps.repository.observe(account, input.url, input.refresh === true) }, 201);
    const catalog = await deps.provider.crawl(input.url, input.refresh === true);
    return reply({ data: await deps.repository.ingest(account, catalog) }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (intelligence) return reply({error: /Invalid/.test(message) ? 'Invalid intelligence query' : 'Commerce intelligence temporarily unavailable; unsupported evidence is never returned'}, /Invalid/.test(message) ? 400 : 503);
    if (/Invalid|require|HTTPS|discover|pagination|coverage|too large|Unexpected|Redirect/.test(message)) return reply({ error: 'Invalid or unsupported public store request' }, 400);
    // Never return connection strings, tokens, raw provider errors or Prisma diagnostics.
    return reply({ error: 'Store intelligence temporarily unavailable; no catalog changes committed' }, 503);
  }
}
