import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSessionSnapshot } from './session-bootstrap';

test('rejected browser bootstrap settles unavailable instead of leaving Checking session forever', async () => {
  assert.deepEqual(await loadSessionSnapshot(async () => { throw new TypeError('Failed to fetch'); }), { kind: 'unavailable' });
});
test('a pending transport is bounded and aborted, never classified as signed out', async () => {
  let signal: AbortSignal | undefined;
  const result = await loadSessionSnapshot(s => { signal = s; return new Promise(() => {}); }, 5);
  assert.deepEqual(result, { kind: 'unavailable' }); assert.equal(signal?.aborted, true);
});
test('only an explicit unauthorized response becomes anonymous', async () => {
  assert.deepEqual(await loadSessionSnapshot(async () => ({ ok: false, status: 401 })), { kind: 'anonymous' });
  for (const status of [429, 500, 503]) assert.deepEqual(await loadSessionSnapshot(async () => ({ ok: false, status })), { kind: 'unavailable' });
});
test('retry recovers same authenticated account; subscription NOT_STARTED is not a trial grant', async () => {
  const response = { ok: true, status: 200, account: { id: 'acct_fixture' }, subscriptions: { api: { status: 'NOT_STARTED', limit: 0 } } };
  const first = await loadSessionSnapshot(async () => { throw new TypeError('Failed to fetch'); }); assert.equal(first.kind, 'unavailable');
  const result = await loadSessionSnapshot<typeof response>(async () => response);
  assert.equal(result.kind, 'authenticated'); if (result.kind === 'authenticated') { assert.equal(result.snapshot.account.id, response.account.id); assert.equal(result.snapshot.subscriptions.api.limit, 0); }
});
test('malformed successful response cannot fabricate a session', async () => {
  assert.deepEqual(await loadSessionSnapshot(async () => ({ ok: true, status: 200, account: 'not-an-account' })), { kind: 'unavailable' });
});
