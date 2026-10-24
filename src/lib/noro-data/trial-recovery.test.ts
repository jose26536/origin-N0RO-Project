import { test } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { postAuthenticationPath, productReturnPath } from './trial-onboarding';
import { createLaunchCheckout } from './billing';
import { getStore, resetStore } from './store';
import { applyBillingObservation, createBillingContract, resetBillingMemory } from './billing-repository';
import { LIVE_LAUNCH_CATALOG, type LaunchProduct } from './launch-catalog';
import { LAUNCH_OFFERS } from './launch-offers';

// LOCAL MEMORY + STRIPE FIXTURES ONLY. Never real Google/card proof.
async function fixture() {
  resetStore(); resetBillingMemory();
  process.env.STRIPE_SECRET_KEY = 'sk_live_fixture';
  process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED = 'true';
  process.env.STRIPE_LIVE_WEBHOOK_SECRET = 'whsec_fixture';
  const a = await getStore().createAccount('recovery@fixture.invalid');
  const sessions = new Map<string, Stripe.Checkout.Session>();
  const keys: string[] = []; let fail = false;
  const price = (id: string) => {
    const product = (Object.keys(LIVE_LAUNCH_CATALOG) as LaunchProduct[]).find(p => LIVE_LAUNCH_CATALOG[p].priceId === id)!;
    return { id, product: LIVE_LAUNCH_CATALOG[product].productId, active: true, livemode: true, currency: 'usd', unit_amount: LAUNCH_OFFERS[product].monthlyUsd * 100, type: 'recurring', recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } };
  };
  const client = { prices: { retrieve: async (id: string) => price(id) }, customers: { create: async () => ({ id: 'cus_fixture' }), retrieve: async () => ({ id: 'cus_fixture', livemode: true, metadata: { noro_account_id: a.id } }) }, checkout: { sessions: {
    create: async (p: Stripe.Checkout.SessionCreateParams, options: Stripe.RequestOptions) => {
      const key = options.idempotencyKey!; keys.push(key);
      if (fail) { fail = false; throw new Error('fixture_transport_failure'); }
      if (sessions.has(key)) return sessions.get(key)!;
      const s = { id: `cs_fixture_${sessions.size}`, url: 'https://checkout.stripe.com/fixture', status: 'open', livemode: true, mode: p.mode, payment_method_collection: p.payment_method_collection, metadata: p.metadata, client_reference_id: p.client_reference_id, customer: p.customer, subscription: null, success_url: p.success_url, cancel_url: p.cancel_url, line_items: { data: [{ quantity: 1, price: price(String(p.line_items![0].price)) }] } } as unknown as Stripe.Checkout.Session;
      assert.equal(p.subscription_data?.trial_period_days, 2); assert.equal(p.payment_method_collection, 'always');
      assert.deepEqual(p.payment_method_types, ['card']); sessions.set(key, s); return s;
    }, retrieve: async (id: string) => [...sessions.values()].find(s => s.id === id)!,
  } } } as unknown as Stripe;
  const run = (product: LaunchProduct = 'api', accountId = a.id, returnTo = '/data/api?tab=keys') => createLaunchCheckout({ accountId, product, origin: 'https://www.n0ro.com', returnTo }, client);
  return { a, client, sessions, keys, run, failNext: () => { fail = true; } };
}

test('OAuth handoff preserves product and safe return URL without treating authentication as trial', async () => {
  for (const product of ['api', 'leads', 'intelligence', 'verify'] as const) {
    const next = `${LAUNCH_OFFERS[product].href}?tab=usage`;
    const path = await postAuthenticationPath('acct_fixture', next, async (account, selected) => { assert.equal(account, 'acct_fixture'); assert.equal(selected, product); return null; });
    const u = new URL(path, 'https://www.n0ro.com');
    assert.equal(u.pathname, '/data/billing'); assert.equal(u.searchParams.get('product'), product);
    assert.equal(u.searchParams.get('activate'), '1'); assert.equal(u.searchParams.get('returnTo'), next);
    assert.equal(await postAuthenticationPath('acct_fixture', next, async () => true), next);
  }
});
test('marketplace Google return stays on marketplace without forcing a launch trial', async () => {
  let entitledCalls = 0;
  assert.equal(
    await postAuthenticationPath('acct_fixture', '/data/marketplace', async () => {
      entitledCalls += 1;
      return null;
    }),
    '/data/marketplace',
  );
  assert.equal(entitledCalls, 0);
});
test('unsafe and cross-product returns cannot escape selected product', () => {
  for (const path of ['https://evil.invalid', '//evil.invalid', '/data/leads', '/data/billing?product=api']) assert.equal(productReturnPath('api', path), '/data/api');
});
test('explicit product selection on generic account entry survives OAuth handoff', async () => {
  const path = await postAuthenticationPath('acct_fixture', '/data?product=intelligence', async () => null);
  const url = new URL(path, 'https://www.n0ro.com'); assert.equal(url.searchParams.get('product'), 'intelligence');
});
test('canceled card collection resumes same bound session immediately; account remains', async () => {
  const f = await fixture(); const first = await f.run(); const again = await f.run();
  assert.ok(first.ok && again.ok); assert.equal(f.sessions.size, 1); assert.equal(f.keys.length, 1);
  const s = [...f.sessions.values()][0]; assert.ok(!s.cancel_url!.includes('activate'));
  assert.match(s.cancel_url!, /product=api/); assert.match(s.success_url!, /returnTo=/);
  assert.ok(await getStore().getAccount(f.a.id));
});
test('confirmed expired checkout creates replacement immediately, not a 24-hour lock', async () => {
  const f = await fixture(); await f.run(); [...f.sessions.values()][0].status = 'expired';
  assert.ok((await f.run()).ok); assert.equal(f.sessions.size, 2); assert.notEqual(f.keys[0], f.keys[1]);
});
test('unknown Stripe create result retries the same idempotency key without orphan lock', async () => {
  const f = await fixture(); f.failNext(); await assert.rejects(f.run(), /fixture_transport_failure/);
  assert.ok((await f.run()).ok); assert.equal(f.keys[0], f.keys[1]);
});
test('concurrent duplicate checkout attempts reuse one contract and provider session', async () => {
  const f = await fixture(); await Promise.all([f.run(), f.run(), f.run()]);
  assert.equal(new Set(f.keys).size, 1); assert.equal(f.sessions.size, 1);
});
test('a completed checkout is never blindly replaced or treated as premium access', async () => {
  const f = await fixture(); await f.run(); [...f.sessions.values()][0].status = 'complete';
  // This fixture supplies no subscription retrieval/verification: confirmation must fail closed.
  await assert.rejects(f.run()); assert.equal(f.sessions.size, 1);
});
test('cross-account and cross-product recovered checkout binding is rejected', async () => {
  const f = await fixture(); await f.run(); const s = [...f.sessions.values()][0];
  s.metadata!.noro_account_id = 'acct_other'; await assert.rejects(f.run(), /billing_checkout_binding_invalid/);
  s.metadata!.noro_account_id = f.a.id; s.metadata!.noro_product = 'leads'; await assert.rejects(f.run(), /billing_checkout_binding_invalid/);
});
test('recovery never resumes a checkout that does not require a card', async () => {
  const f = await fixture(); await f.run(); [...f.sessions.values()][0].payment_method_collection = 'if_required';
  const result = await f.run(); assert.ok(!result.ok); assert.equal(result.code, 'trial_card_required');
});
test('old uncertain create result cannot replay a pruned idempotency key', async t => {
  const f = await fixture(); f.failNext(); await assert.rejects(f.run()); const now = Date.now();
  t.mock.method(Date, 'now', () => now + 24 * 60 * 60 * 1000);
  const result = await f.run(); assert.ok(!result.ok); assert.equal(result.code, 'checkout_reconciliation_required');
  assert.equal(f.keys.length, 1);
});
test('independent product checkouts are not merged', async () => {
  const f = await fixture(); await f.run('api'); await f.run('leads'); assert.equal(f.sessions.size, 2);
});
test('concurrent expired-session recovery replaces it once', async () => {
  const f = await fixture(); await f.run(); [...f.sessions.values()][0].status = 'expired';
  const results = await Promise.allSettled([f.run(), f.run()]);
  assert.ok(results.every(r => r.status === 'fulfilled' && r.value.ok));
  assert.equal(f.sessions.size, 2);
});
test('entitled billing handoff opens selected product rather than another activation', async () => {
  assert.equal(await postAuthenticationPath('acct_fixture', '/data/billing?product=leads&returnTo=%2Fdata%2Fleads%3Ftab%3Dcompanies', async () => true), '/data/leads?tab=companies');
});
test('verified existing subscriber bypasses Checkout entirely', async () => {
  const f = await fixture(); const c = await createBillingContract({ accountId: f.a.id, mode: 'test', product: 'api', plan: 'launch_trial', amountCents: 5900, credits: 0 });
  const { bindCheckout } = await import('./billing-repository'); await bindCheckout(c.id, 'cs_existing', 'price_existing', 'prod_existing');
  const now = Math.floor(Date.now()/1000);
  await applyBillingObservation({ contractId: c.id, accountId: f.a.id, mode: 'test', eventId: 'fixture_verified', eventType: 'checkout.session.completed', created: now, sessionId: 'cs_existing', customerId: 'cus_existing', subscriptionId: 'sub_existing', status: 'trialing', trialVerified: true, trialStart: now, trialEnd: now + 172800 });
  const result = await f.run(); assert.ok(result.ok); assert.equal(result.url, 'https://www.n0ro.com/data/api?tab=keys'); assert.equal(f.keys.length, 0);
  // A verified paid invoice replaces the trial; it must also bypass another card request.
  await applyBillingObservation({ contractId: c.id, accountId: f.a.id, mode: 'test', eventId: 'fixture_paid', eventType: 'invoice.paid', created: now + 1, sessionId: 'cs_existing', customerId: 'cus_existing', subscriptionId: 'sub_existing', status: 'active', paymentId: 'in_fixture', periodStart: now, periodEnd: now + 2592000, amountCents: 5900 });
  assert.ok((await f.run()).ok); assert.equal(f.keys.length, 0);
});
