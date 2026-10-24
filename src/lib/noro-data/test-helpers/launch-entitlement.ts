/** Unit-test billing state only. Never evidence of a real Stripe/customer trial. */
import assert from 'node:assert/strict';
import { setStore, shouldUsePrismaStore, type NoroDataStore } from '../store';
import { activeLaunchContract, applyBillingObservation, bindCheckout, createBillingContract } from '../billing-repository';
import { LIVE_LAUNCH_CATALOG, type LaunchProduct } from '../launch-catalog';
import { LAUNCH_OFFERS } from '../launch-offers';

export async function entitleTestAccount(store: NoroDataStore, accountId: string, product: LaunchProduct = 'api') {
  assert.ok(process.env.NODE_TEST_CONTEXT, 'Only the node test runner may create fixture billing state');
  assert.equal(shouldUsePrismaStore(), false, 'Fixture entitlement cannot write a database');
  setStore(store);
  if (await activeLaunchContract(accountId, product)) return;
  const mapping = LIVE_LAUNCH_CATALOG[product];
  const contract = await createBillingContract({ accountId, mode: 'test', product, plan: 'launch_trial', amountCents: LAUNCH_OFFERS[product].monthlyUsd * 100, credits: 0, ...mapping });
  const session = `cs_fixture_${contract.id}`;
  await bindCheckout(contract.id, session, mapping.priceId, mapping.productId);
  const start = Math.floor(Date.now() / 1000);
  const result = await applyBillingObservation({ eventId: `fixture_${contract.id}`, eventType: 'checkout.session.completed', created: start, mode: 'test', accountId, contractId: contract.id, sessionId: session, customerId: `cus_fixture_${contract.id}`, subscriptionId: `sub_fixture_${contract.id}`, status: 'trialing', trialVerified: true, trialStart: start, trialEnd: start + 172800 });
  assert.equal(result.outcome, 'trial_verified');
}
