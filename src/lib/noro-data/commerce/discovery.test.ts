import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDiscovery, ShopifyImportDetection } from './discovery';
import { discoveryHttp } from './discovery-http';
import { PublicAccessPolicy, robotsAllowed } from './access-policy';
const row = { domain: 'https://WWW.Shop.Example/products?p=1', discovery_source: 'operator-owned-csv', discovered_at: '2026-10-01T00:00:00Z' };
test('discovery CSV/JSON/manual imports normalize the same domain without external discovery', () => {
  const csv = 'domain,discovery_source,discovered_at\r\n"'+row.domain+'","operator,import",'+row.discovered_at;
  assert.equal(parseDiscovery(csv, 'csv')[0].domain, 'shop.example');
  assert.equal(parseDiscovery(csv, 'csv')[0].discovery_source, 'operator,import');
  assert.equal(parseDiscovery(JSON.stringify([row]), 'json')[0].domain, 'shop.example');
  assert.equal(parseDiscovery(JSON.stringify(row), 'manual')[0].domain, 'shop.example');
});
test('discovery rejects malformed headers/rows, oversized input, future dates and extra fields', () => {
  for (const body of ['domain\na.com', 'domain,discovery_source,discovered_at\na.com,x', 'domain,discovery_source,discovered_at\n"unclosed,x,date']) assert.throws(() => parseDiscovery(body,'csv'));
  for (const body of [{...row,accountId:'foreign'}, {...row,discovered_at:'2099-01-01T00:00:00Z'}, {...row,discovery_source:''}, {...row,domain:'https://user:pass@private.example'}]) assert.throws(() => parseDiscovery(JSON.stringify(body),'manual'));
  assert.throws(() => parseDiscovery('x'.repeat(128001),'csv'));
});
test('Shopify detection stores real header/HTML evidence and contacts only imported domain and robots', async () => {
  const urls: string[] = [];
  const fetcher = (async (url: string) => { urls.push(url); return url.endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : new Response('<script src="https://cdn.shopify.com/assets/app.js"></script>'); }) as typeof fetch;
  const detection = await new ShopifyImportDetection(fetcher, async () => new URL('https://shop.example'), async () => {}).detect(row.domain);
  assert.equal(detection.platform,'shopify'); assert.ok(detection.evidence.some(e => e.body.includes('cdn.shopify.com')));
  assert.deepEqual(urls, ['https://shop.example/robots.txt','https://shop.example']);
});
test('no Shopify evidence produces no registered store', async () => {
  const fetcher = (async (url: string) => new Response(url.endsWith('/robots.txt') ? '' : '<h1>Generic site</h1>')) as typeof fetch;
  await assert.rejects(new ShopifyImportDetection(fetcher, async () => new URL('https://shop.example'), async () => {}).detect('shop.example'));
});
test('robots longest match and specific user-agent restrictions are enforced', () => {
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /\nAllow: /products', '/products/a'),true);
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /api/*', '/api/2026/graphql.json'),false);
  assert.equal(robotsAllowed('User-agent: *\nAllow: /\nUser-agent: N0roCommerce\nDisallow: /','/'),false);
  assert.throws(() => robotsAllowed('<html>Challenge</html>','/'));
});
test('blocked robots never fetch the homepage; unavailable policy fails closed', async () => {
  for (const response of [new Response('User-agent: *\nDisallow: /'), new Response('',{status:403})]) {
    let calls = 0; const fetcher = (async () => { calls++; return response; }) as typeof fetch;
    await assert.rejects(new ShopifyImportDetection(fetcher, async () => new URL('https://shop.example'), async () => {}).detect('shop.example')); assert.equal(calls,1);
  }
});
test('robots redirects validate HTTPS and every destination; absent robots are explicit evidence', async () => {
  const validated: string[] = [];
  const policy = new PublicAccessPolicy((async () => new Response('', { status:302,headers:{location:'https://private.example/robots.txt'} })) as typeof fetch, async url => { validated.push(url); if (url.includes('private')) throw new Error('Private'); });
  await assert.rejects(policy.assert('https://shop.example')); assert.ok(validated.some(u => u.includes('private')));
  const absent = new PublicAccessPolicy((async () => new Response('Missing',{status:404})) as typeof fetch, async () => {}); await absent.assert('https://shop.example'); assert.equal(JSON.parse(absent.evidence()[0].body).status,404);
});
test('manual import requires account, operator, same origin, bounds and rate limit before detection', async () => {
  let calls = 0; const deps = { account: async () => 'one', operator: async () => true, rateLimit: async () => false, provider: { id:'fixture', detect: async () => { calls++; throw new Error('No evidence'); } }, registry: {} as never };
  const req = (body = JSON.stringify(row), origin = 'https://n0ro.com') => new Request('https://n0ro.com/api?format=manual',{method:'POST',headers:{origin},body});
  assert.equal((await discoveryHttp(req(),{...deps,account:async()=>null})).status,401);
  assert.equal((await discoveryHttp(req(),{...deps,operator:async()=>false})).status,403);
  assert.equal((await discoveryHttp(req('{}','https://foreign.example'),deps)).status,403);
  assert.equal((await discoveryHttp(req(),{...deps,rateLimit:async()=>true})).status,429);
  assert.equal((await discoveryHttp(req('x'.repeat(128001)),deps)).status,413);
  assert.equal((await discoveryHttp(req('not json'),deps)).status,400); assert.equal(calls,0);
  assert.equal((await discoveryHttp(req(),deps)).status,201); assert.equal(calls,1);
});
