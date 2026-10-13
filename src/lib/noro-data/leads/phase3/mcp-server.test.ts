import assert from 'node:assert/strict';
import { it } from 'node:test';
import { handleMcp } from './mcp-server';

// Protocol-level checks with a stub backend. Live transport and tenant isolation are proven against the running app.
const calls: Array<{ action: string; args: Record<string, unknown> }> = [];
const backend = async (action: string, args: Record<string, unknown>, authorization: string) => {
  calls.push({ action, args });
  if (authorization !== 'Bearer good') return { status: 401, body: { data: { code: 'unauthorized' } } };
  if (action === 'context') return { status: 200, body: { requestId: 'r', data: null } };
  return action === 'people' ? { status: 403, body: { data: { status: 'BLOCKED' } } } : { status: 200, body: { data: [{ leadId: 'lead:test-only' }] } };
};
const post = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer good' }) => handleMcp(new Request('http://127.0.0.1:3252/api/v1/noro-data/leads/mcp', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), backend, 'req-test');

it('initialize negotiates a supported protocol version and rejects bad credentials', async () => {
  const ok = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } })).json();
  assert.equal(ok.result.protocolVersion, '2025-03-26'); assert.deepEqual(ok.result.capabilities, { tools: { listChanged: false } });
  const bad = await post({ jsonrpc: '2.0', id: 2, method: 'initialize', params: {} }, { authorization: 'Bearer wrong' });
  assert.equal(bad.status, 401); assert.equal(bad.headers.get('www-authenticate'), 'Bearer');
  assert.equal((await post({ jsonrpc: '2.0', id: 3, method: 'ping' }, {})).status, 401, 'no bearer, no access');
});

it('tools/list exposes real tools with schemas and marks blocked tools', async () => {
  const { result } = await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json();
  const byName = Object.fromEntries(result.tools.map((t: { name: string }) => [t.name, t]));
  assert.deepEqual(byName.leads_draft.inputSchema.required, ['leadId', 'campaignId', 'icpId', 'idempotencyKey', 'confirm']);
  assert.match(byName.leads_email_verify.description, /^BLOCKED/);
});

it('tools/call maps to the backend action, refuses tenant selection and reports errors as tool errors', async () => {
  calls.length = 0;
  const list = await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'leads_list', arguments: {} } })).json();
  assert.equal(list.result.isError, false); assert.deepEqual(calls.at(-1), { action: 'list', args: {} });
  const tenant = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'leads_list', arguments: { accountId: 'someone-else' } } })).json();
  assert.equal(tenant.result.isError, true); assert.equal(calls.length, 1, 'backend never called with a tenant override');
  const blocked = await (await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'leads_people', arguments: {} } })).json();
  assert.deepEqual([blocked.result.isError, blocked.result.structuredContent.status], [true, 'BLOCKED']);
  assert.equal((await (await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope' } })).json()).error.code, -32602);
  const missing = await (await post({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'leads_company_context', arguments: { companyId: 'not-mine' } } })).json();
  assert.equal(missing.result.content[0].text, 'null', 'a null backend result stays null, never the envelope');
});

it('transport rules: notifications get 202, bad JSON and batches are rejected, cross-origin and GET refused', async () => {
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.equal((await (await post('{')).json()).error.code, -32700);
  assert.equal((await (await post([{ jsonrpc: '2.0', id: 1, method: 'ping' }])).json()).error.code, -32600);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { authorization: 'Bearer good', origin: 'https://evil.example' })).status, 403);
  assert.equal((await handleMcp(new Request('http://127.0.0.1:3252/x', { method: 'GET' }), backend, 'r')).status, 405);
  assert.equal((await (await post({ jsonrpc: '2.0', id: 9, method: 'resources/list' })).json()).error.code, -32601);
});
