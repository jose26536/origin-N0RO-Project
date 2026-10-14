import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { assertPublicHttpUrl } from '../ssrf';
import type { Catalog, CommerceProvider, Evidence } from './types';
import { PublicAccessPolicy, assertNoAccessChallenge, type AccessPolicy } from './access-policy';
import { crawlSignal } from './crawl-lease';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const money = z.object({ amount: z.string().regex(/^\d+(\.\d+)?$/), currencyCode: z.string().regex(/^[A-Z]{3}$/) });
const variantsSchema = z.object({ nodes: z.array(z.object({ id: z.string(), title: z.string(), sku: z.string().nullable().optional(), price: money, compareAtPrice: money.nullable(), availableForSale: z.boolean() })), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }) });
const productSchema = z.object({ id: z.string(), title: z.string(), handle: z.string(), description: z.string(), productType: z.string(), vendor: z.string(), availableForSale: z.boolean().optional(), variants: variantsSchema.optional(), onlineStoreUrl: z.string().url().nullable(), priceRange: z.object({ minVariantPrice: z.object({ amount: z.string().regex(/^\d+(\.\d+)?$/), currencyCode: z.string().regex(/^[A-Z]{3}$/) }) }), collections: z.object({ nodes: z.array(z.object({ id: z.string(), title: z.string(), handle: z.string() })), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable().optional() }) }) });
const responseSchema = z.object({ data: z.object({ shop: z.object({ name: z.string(), primaryDomain: z.object({ url: z.string().url() }) }), products: z.object({ nodes: z.array(productSchema), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }) }) }) });
export class ShopifyProvider implements CommerceProvider {
  private redirects:Evidence[]=[];
  private cache = new Map<string, { expires: number; catalog: Catalog }>();
  private lastRequest = 0;
  private gate: Promise<void> = Promise.resolve();
  constructor(private fetcher: typeof fetch = fetch, private validate: (url: string) => Promise<unknown> = assertPublicHttpUrl, private pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), private maxPages = 50, private maxProductPages = 5, private access: AccessPolicy = new PublicAccessPolicy(fetcher, validate)) {}
  private async read(url: string, init: RequestInit = {}): Promise<{ body: string; contentType: string; url: string; status: number; headers: Record<string,string>; byteSize: number; responseCompleteness: 'COMPLETE' }> {
    crawlSignal()?.throwIfAborted();
    for (let redirect = 0; redirect < 5; redirect++) {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || (parsed.port && parsed.port !== '443')) throw new Error('HTTPS public URLs required');
      await this.validate(url);
      await this.access.assert(url);
      for (let attempt = 0; attempt < 3; attempt++) {
        const turn = this.gate.then(async () => { await this.pause(Math.max(0, 250 - (Date.now() - this.lastRequest))); this.lastRequest = Date.now(); });
        this.gate = turn.catch(() => {}); await turn;
        let response: Response;
        try { response = await this.fetcher(url, { ...init, headers: { 'User-Agent': 'N0roCommerce/1.0', ...Object.fromEntries(new Headers(init.headers)) }, redirect: 'manual', signal: AbortSignal.any([AbortSignal.timeout(15000),crawlSignal(),init.signal].filter((s):s is AbortSignal=>!!s)) }); }
        catch (error) { crawlSignal()?.throwIfAborted(); if (attempt === 2) throw error; await this.pause(500 * 2 ** attempt); continue; }
        if ([301,302,303,307,308].includes(response.status)) {
          const location = response.headers.get('location');
          const stream=response.body?.getReader();const chunks:Uint8Array[]=[];let size=0;let truncated=false;
          if(stream)while(true){const part=await stream.read();if(part.done)break;if(size+part.value.length>64000){chunks.push(part.value.subarray(0,64000-size));size=64000;truncated=true;await stream.cancel();break;}chunks.push(part.value);size+=part.value.length;}
          const body=Buffer.concat(chunks).toString('utf8');this.redirects.push({id:randomUUID(),url,fetchedAt:new Date().toISOString(),sha256:hash(body),body,contentType:response.headers.get('content-type')??'',status:response.status,headers:{location:location??''},byteSize:size,responseCompleteness:truncated?'PARTIAL':'COMPLETE'});
          if (!location || init.method === 'POST') throw new Error('Unexpected provider redirect');
          url = new URL(location, url).href; break;
        }
        if ([429,502,503,504].includes(response.status) && attempt < 2) { await response.body?.cancel(); await this.pause(500 * 2 ** attempt); continue; }
        if (!response.ok) { await response.body?.cancel(); throw new Error(`Public provider HTTP ${response.status}`); }
        if (Number(response.headers.get('content-length') ?? 0) > 8_000_000) throw new Error('Source too large');
        const reader = response.body?.getReader();
        if (!reader) throw new Error('Empty source');
        const chunks: Uint8Array[] = []; let length = 0;
        while (true) { const part = await reader.read(); if (part.done) break; length += part.value.length; if (length > 8_000_000) { await reader.cancel(); throw new Error('Source too large'); } chunks.push(part.value); }
        return { body: Buffer.concat(chunks).toString('utf8'), contentType: response.headers.get('content-type') ?? '', url, status: response.status, headers: Object.fromEntries([...response.headers].filter(([k]) => /^(content-type|content-length|etag|last-modified|x-shop.*)$/i.test(k))), byteSize: length, responseCompleteness: 'COMPLETE' };
      }
    }
    throw new Error('Redirect limit');
  }
  async crawl(input: string, refresh = false): Promise<Catalog> {
    this.redirects=[];
    await this.validate(input);
    const origin = new URL(input).origin;
    const cached = this.cache.get(origin);
    if (!refresh && cached && cached.expires > Date.now()) return structuredClone(cached.catalog);
    const evidence: Evidence[] = [];
    const started = Date.now(); let retainedBytes = 0;
    const retain = (r: { body: string; url: string; contentType: string }) => { retainedBytes += Buffer.byteLength(r.body); if (retainedBytes > 24_000_000) throw new Error('Source evidence too large'); const e = { ...r, id: randomUUID(), fetchedAt: new Date().toISOString(), sha256: hash(r.body) }; evidence.push(e); return e; };
    const home = retain(await this.read(origin));
    assertNoAccessChallenge(home.body);
    const hosts = new Set([...home.body.matchAll(/(?:Shopify\.shop\s*=\s*["']|["']shop["']\s*:\s*["'])([a-z0-9-]+\.myshopify\.com)/gi)].map(m => m[1].toLowerCase()));
    if (new URL(home.url).hostname.endsWith('.myshopify.com')) hosts.add(new URL(home.url).hostname);
    if (hosts.size !== 1) throw new Error('Could not uniquely discover a public Shopify store');
    const endpoint = `https://${[...hosts][0]}/api/2026-10/graphql.json`;
    const products: Catalog['products'] = []; let cursor: string | null = null; let complete = false; let name = ''; let sourceUrl = home.url; let storeEvidenceId: string | undefined;
    for (let page = 0; page < this.maxPages; page++) {
      if (page > 0 && Date.now() - started > 90000) break;
      const query = 'query($cursor:String){shop{name primaryDomain{url}} products(first:100,after:$cursor){nodes{id title handle description productType vendor onlineStoreUrl priceRange{minVariantPrice{amount currencyCode}} availableForSale variants(first:100){nodes{id title sku price{amount currencyCode} compareAtPrice{amount currencyCode} availableForSale} pageInfo{hasNextPage endCursor}} collections(first:100){nodes{id title handle} pageInfo{hasNextPage endCursor}}} pageInfo{hasNextPage endCursor}}}';
      const source = retain(await this.read(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { cursor } }) }));
      const decoded = JSON.parse(source.body);
      if (decoded.errors?.length) throw new Error('Public Storefront API unavailable for this store');
      const data = responseSchema.parse(decoded).data;
      if (name && (name !== data.shop.name || sourceUrl !== data.shop.primaryDomain.url)) throw new Error('Invalid store identity across pages');
      storeEvidenceId ??= source.id;
      name = data.shop.name; sourceUrl = data.shop.primaryDomain.url;
      for (const p of data.products.nodes) {
        const collections = p.collections.nodes.map(c => ({ ...c, evidenceId: source.id }));
        let collectionPage = p.collections.pageInfo; let collectionPages = 0;
        while (collectionPage.hasNextPage) {
          if (++collectionPages > 50 || Date.now() - started > 90000 || !collectionPage.endCursor) throw new Error('Collection pagination exceeds supported coverage; no snapshot saved');
          const collectionSource = retain(await this.read(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'query($id:ID!,$cursor:String){product(id:$id){collections(first:100,after:$cursor){nodes{id title handle} pageInfo{hasNextPage endCursor}}}}', variables: { id: p.id, cursor: collectionPage.endCursor } }) }));
          const decodedCollections = JSON.parse(collectionSource.body);
          if (decodedCollections.errors?.length) throw new Error('Public collection source unavailable');
          const extra = productSchema.shape.collections.parse(decodedCollections.data?.product?.collections);
          if (extra.pageInfo.hasNextPage && extra.pageInfo.endCursor === collectionPage.endCursor) throw new Error('Invalid collection pagination cursor');
          for (const collection of extra.nodes) { if (collections.some(c => c.id === collection.id)) throw new Error('Invalid duplicate collection'); collections.push({ ...collection, evidenceId: collectionSource.id }); }
          collectionPage = extra.pageInfo;
        }
        if (products.some(existing => existing.id === p.id)) throw new Error('Inconsistent product pagination');
        const variants = p.variants?.nodes.map(v => ({ id: v.id, title: v.title, sku: v.sku, price: v.price.amount, currency: v.price.currencyCode, compareAtPrice: v.compareAtPrice?.amount ?? null, available: v.availableForSale, evidenceId: source.id }));
        let variantPage = p.variants?.pageInfo; let variantPages = 0;
        while (variantPage?.hasNextPage) {
          if (++variantPages > 50 || Date.now() - started > 90000 || !variantPage.endCursor) throw new Error('Variant coverage incomplete; no snapshot saved');
          const variantSource = retain(await this.read(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'query($id:ID!,$cursor:String){product(id:$id){variants(first:100,after:$cursor){nodes{id title sku price{amount currencyCode} compareAtPrice{amount currencyCode} availableForSale} pageInfo{hasNextPage endCursor}}}}', variables: { id: p.id, cursor: variantPage.endCursor } }) }));
          const decodedVariants = JSON.parse(variantSource.body);
          if (decodedVariants.errors?.length) throw new Error('Public variant source unavailable');
          const extra = variantsSchema.parse(decodedVariants.data?.product?.variants);
          if (extra.pageInfo.hasNextPage && extra.pageInfo.endCursor === variantPage.endCursor) throw new Error('Invalid variant pagination');
          for (const v of extra.nodes) { if (variants!.some(old => old.id === v.id)) throw new Error('Invalid duplicate variant'); variants!.push({ id: v.id, title: v.title, sku: v.sku, price: v.price.amount, currency: v.price.currencyCode, compareAtPrice: v.compareAtPrice?.amount ?? null, available: v.availableForSale, evidenceId: variantSource.id }); }
          variantPage = extra.pageInfo;
        }
        products.push({ id: p.id, title: p.title, handle: p.handle, description: p.description, category: p.productType, vendor: p.vendor, url: p.onlineStoreUrl, price: p.priceRange.minVariantPrice.amount, currency: p.priceRange.minVariantPrice.currencyCode, collections, evidenceId: source.id, variants, variantsComplete: variants ? true : undefined, available: p.availableForSale });
      }
      if (!data.products.pageInfo.hasNextPage) { complete = true; break; }
      const next = data.products.pageInfo.endCursor;
      if (!next || next === cursor) throw new Error('Invalid pagination cursor'); cursor = next;
    }
    const pageText = (body: string) => body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    for (const product of products.filter(p => p.url).sort((a,b) => a.id.localeCompare(b.id)).slice(0, this.maxProductPages)) {
      if (Date.now() - started > 90000) break;
      // Catalog ingestion remains usable when a public landing page is independently unavailable.
      try { const page = retain(await this.read(product.url!)); assertNoAccessChallenge(page.body); product.pageHash = hash(pageText(page.body)); product.pageEvidenceId = page.id; } catch { /* No page observation is fabricated. */ }
    }
    const catalog: Catalog = { domain: new URL(sourceUrl).hostname, name, url: sourceUrl, provider: 'shopify-storefront-public', observedAt: evidence.at(-1)!.fetchedAt, complete, products, evidence, pageHash: hash(pageText(home.body)), homeEvidenceId: home.id, storeEvidenceId };
    catalog.completeness = complete ? 'COMPLETE' : 'PARTIAL';
    const accessEvidence = this.access.evidence().filter(e => [new URL(home.url).origin, new URL(endpoint).origin, ...products.filter(p => p.pageEvidenceId).map(p => new URL(p.url!).origin)].includes(new URL(e.url).origin));
    for (const e of accessEvidence) e.id = randomUUID();
    catalog.evidence.push(...accessEvidence);
    catalog.evidence.push(...this.redirects);
    catalog.accessEvidenceIds = accessEvidence.map(e => e.id);
    catalog.technology = [{ name: 'Shopify', evidenceId: home.id }];
    if (this.cache.size >= 5) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(origin, { expires: Date.now() + 60000, catalog });
    return structuredClone(catalog);
  }
}
