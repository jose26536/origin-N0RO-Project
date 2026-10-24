import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncBoundCheckouts } from './billing-confirmation';
import type { BillingContract } from './billing-state';
test('sync repairs a bound checkout without a webhook subscription ID, and continues after unavailable sessions', async () => {
  const ids: string[] = [];
  const contracts = [{sessionId:'cs_missing_webhook'}, {sessionId:'cs_unavailable'}, {sessionId:'cs_existing',subscriptionId:'sub_existing'}, {sessionId:'cs_terminal',terminal:true}, {}] as BillingContract[];
  const result = await syncBoundCheckouts(contracts, async id => { ids.push(id); if (id === 'cs_unavailable') throw Error('provider unavailable'); return {ok:id !== 'cs_missing_webhook'}; });
  assert.deepEqual(ids, ['cs_missing_webhook','cs_unavailable','cs_existing']);
  assert.deepEqual(result, {checked:3,pending:2});
});
