import test from 'node:test';
import assert from 'node:assert/strict';
import { getStore, resetStore } from '../../store';
import { phase3Http } from './http';
import type { LeadPipeline } from './pipeline';

// On Fly the app sees its internal URL (http://0.0.0.0:8080), not https://www.n0ro.com.
const FLY_INTERNAL = 'http://0.0.0.0:8080/api/v1/noro-data/leads/pipeline';

function post(origin: string) {
  return new Request(FLY_INTERNAL, { method: 'POST', headers: { 'content-type': 'application/json', origin, host: 'www.n0ro.com' }, body: JSON.stringify({ action: 'no_such_action' }) });
}

test('Leads browser requests from n0ro.com pass the same-site check behind the Fly proxy', async () => {
  resetStore();
  const account = await getStore().createAccount('leads-same-site@fixture.example');
  const deps = { store: getStore(), pipeline: {} as LeadPipeline, sessionAccount: account.id, entitled: async () => true };

  const fromSite = await phase3Http(post('https://www.n0ro.com'), deps);
  const siteBody = await fromSite.json() as { data?: { code?: string } };
  assert.notEqual(siteBody.data?.code, 'forbidden_origin', 'n0ro.com must not be refused as cross-site');

  const fromElsewhere = await phase3Http(post('https://evil.example'), deps);
  assert.equal(fromElsewhere.status, 403);
  assert.equal(((await fromElsewhere.json()) as { data: { code: string } }).data.code, 'forbidden_origin');
});
