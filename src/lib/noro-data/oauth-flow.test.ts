import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import { oauthInitiationRedirect, observedOAuth, oauthExchangeReason, OAuthExchangeError } from './observability-flow';
import { googleCustomerAccountResult } from './oauth-account';
import { createMemoryStore } from './store';
import { makeBehaviorEvent } from './behavior-events';

const site = 'https://www.n0ro.com';
const fixtureUser = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'local-oauth@fixture.invalid', email_confirmed_at: '2026-10-07T00:00:00Z', created_at: '2026-10-07T00:00:00Z', app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: {}, identities: [{ id: 'fixture-identity', user_id: '11111111-1111-4111-8111-111111111111', identity_data: {}, provider: 'google', created_at: '', updated_at: '', identity_id: 'fixture-identity' }] };
function harness() {
  const jars = new Map<string, Map<string, string>>();
  let challenge = '', attempts = 0, used = false;
  const fixtureToken = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: fixtureUser.id, exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url'), 'fixture-signature'].join('.');
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input); attempts++;
    if (url.includes('/token')) {
      const body = JSON.parse(String(init?.body));
      if (used || createHash('sha256').update(body.code_verifier || '').digest('base64url') !== challenge) return Response.json({ error: 'invalid_grant', code: 'bad_code_verifier', msg: 'fixture rejection' }, { status: 400 });
      used = true;
      return Response.json({ access_token: fixtureToken, refresh_token: 'local-fixture-refresh', expires_in: 3600, token_type: 'bearer', user: fixtureUser });
    }
    if (url.includes('/user')) return Response.json(fixtureUser);
    throw new Error('unexpected local fixture request');
  };
  const client = (host: string) => {
    if (!jars.has(host)) jars.set(host, new Map());
    const jar = jars.get(host)!;
    return createServerClient('https://fixture.supabase.co', 'fixture-anon-key', { global: { fetch: fetcher }, cookies: { getAll: () => [...jar].map(([name,value]) => ({name,value})), setAll: rows => { for (const row of rows) { assert.equal(row.options.domain, undefined); if (row.options.maxAge === 0) jar.delete(row.name); else jar.set(row.name,row.value); } } } });
  };
  return { client, jars, attempts: () => attempts, init: async (host: string) => {
    const result = await client(host).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: site+'/auth/callback', skipBrowserRedirect: true } });
    assert.equal(result.error,null); challenge = new URL(result.data.url!).searchParams.get('code_challenge')!;
  } };
}
test('Fly HTTP internal URL cannot cause an apex verifier / www callback split', () => {
  assert.equal(oauthInitiationRedirect('n0ro.com',site,'/data')?.toString(), site+'/auth/google?next=%2Fdata');
  assert.equal(oauthInitiationRedirect('www.n0ro.com',site,'/data'), null);
  for (const host of [null,'evil.invalid','www.n0ro.com.evil.invalid','www.n0ro.com:8443']) assert.equal(oauthInitiationRedirect(host,site,'/data')?.origin,site);
});
test('actual Supabase SDK reproduces missing PKCE before token exchange on cross-host callback', async () => {
  const h = harness(); await h.init('n0ro.com');
  const result = await h.client('www.n0ro.com').auth.exchangeCodeForSession('local-fixture-code');
  assert.equal(result.error?.code,'pkce_code_verifier_not_found'); assert.equal(h.attempts(),0);
});
test('canonical initiation allows actual SDK exchange, persistent auth cookies and idempotent product linking', async () => {
  const h = harness(), store = createMemoryStore();
  const redirect = oauthInitiationRedirect('n0ro.com',site,'/data')!;
  assert.equal(h.jars.size,0); await h.init(redirect.host);
  const result = await h.client(redirect.host).auth.exchangeCodeForSession('local-fixture-code');
  assert.equal(result.error,null);
  assert.ok([...h.jars.get(redirect.host)!.keys()].some(name => name.includes('auth-token') && !name.includes('verifier')));
  const verified = await h.client(redirect.host).auth.getUser(); assert.equal(verified.error,null);
  const first = await googleCustomerAccountResult(store,verified.data.user!);
  const again = await googleCustomerAccountResult(store,verified.data.user!);
  assert.equal(first.created,true); assert.equal(again.created,false); assert.equal(first.account.id,again.account.id); assert.equal((await store.listAccounts()).length,1);
  const duplicate = await h.client(redirect.host).auth.exchangeCodeForSession('local-fixture-code');
  assert.ok(duplicate.error); assert.equal((await store.listAccounts()).length,1);
  const persisted = await h.client(redirect.host).auth.getUser(); assert.equal(persisted.data.user?.id,fixtureUser.id);
});
test('missing verifier failure logs only safe category and never reaches account/session creation', async () => {
  const rows: unknown[] = []; let linked = false;
  const result = await observedOAuth({ code:'private-code', providerError:false, exchange:async () => { throw new OAuthExchangeError(oauthExchangeReason('pkce_code_verifier_not_found')); }, account:async () => { linked=true; return {accountId:'acct_fixture',created:false}; }, session:async () => { throw new Error('must not reach session'); }, emit:async (event,id,metadata) => { rows.push({event,id,metadata}); } });
  assert.equal(result,null); assert.equal(linked,false); assert.ok(JSON.stringify(rows).includes('OAUTH_PKCE_VERIFIER_MISSING')); assert.ok(!JSON.stringify(rows).includes('private-code'));
  const row = makeBehaviorEvent({ event:'GOOGLE_OAUTH_CALLBACK_FAILED',path:'/auth/callback',metadata:{reason:'OAUTH_PKCE_VERIFIER_MISSING'} },{ visitorId:null,sessionId:null,accountId:null });
  assert.equal(row?.metadata.reason,'OAUTH_PKCE_VERIFIER_MISSING');
});
test('provider payload cannot become a diagnostic reason', () => {
  assert.equal(oauthExchangeReason('private-provider-message'),'OAUTH_EXCHANGE_FAILED');
  assert.equal(oauthExchangeReason('bad_code_verifier'),'OAUTH_PKCE_VERIFIER_MISMATCH');
  assert.equal(oauthExchangeReason('flow_state_expired'),'OAUTH_CODE_EXPIRED');
});
