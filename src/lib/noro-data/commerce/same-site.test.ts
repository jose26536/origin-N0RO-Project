import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sameSiteRequest } from '../billing-origin';
import { commerceHttp, type CommerceDependencies } from './http';

// On Fly the app sees its internal URL (http://0.0.0.0:8080), not https://www.n0ro.com.
const FLY_INTERNAL = 'http://0.0.0.0:8080/api/v1/noro-data/commerce/stores';

function post(origin?: string, url = FLY_INTERNAL, host = 'www.n0ro.com') {
  const headers: Record<string, string> = { 'content-type': 'application/json', host };
  if (origin) headers.origin = origin;
  return new Request(url, { method: 'POST', headers, body: JSON.stringify({ url: 'https://store.example' }) });
}

function deps(): CommerceDependencies & { observed: string[] } {
  const observed: string[] = [];
  return {
    observed,
    authenticate: async () => 'acct_1',
    rateLimit: async () => false,
    provider: { crawl: async () => { throw new Error('unused'); } },
    repository: {
      observe: async (_account, url) => { observed.push(url); return { storeId: 's1' }; },
      ingest: async () => ({}),
      query: async () => [],
    },
  };
}

describe('Commerce same-site check behind the Fly proxy', () => {
  it('accepts n0ro.com browser requests that arrive on the internal URL', () => {
    assert.equal(sameSiteRequest(post('https://www.n0ro.com')), true);
    assert.equal(sameSiteRequest(post('https://n0ro.com')), true);
  });

  it('still accepts a local dev request', () => {
    assert.equal(sameSiteRequest(post('http://localhost:3001', 'http://localhost:3001/api/v1/noro-data/commerce/stores', 'localhost:3001')), true);
  });

  it('rejects foreign or missing origins', () => {
    assert.equal(sameSiteRequest(post('https://evil.example')), false);
    assert.equal(sameSiteRequest(post()), false);
  });

  it('adding a store from www.n0ro.com reaches the crawler (was 403 in production)', async () => {
    const d = deps();
    const response = await commerceHttp(post('https://www.n0ro.com'), ['stores'], d);
    assert.equal(response.status, 201);
    assert.deepEqual(d.observed, ['https://store.example']);
  });

  it('a cross-site browser POST is still refused', async () => {
    const d = deps();
    const response = await commerceHttp(post('https://evil.example'), ['stores'], d);
    assert.equal(response.status, 403);
    assert.deepEqual(d.observed, []);
  });
});
