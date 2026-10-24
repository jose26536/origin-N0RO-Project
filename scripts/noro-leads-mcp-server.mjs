/** Local MCP stdio bridge to authenticated N0RO routes. No independent storage. */
import readline from 'node:readline';

const baseUrl = process.env.NORO_MCP_BASE_URL ?? 'http://127.0.0.1:3252';
const sessionCookie = process.env.NORO_MCP_SESSION_COOKIE;
const apiKey = process.env.NORO_MCP_API_KEY;
const base = new URL(baseUrl);
if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.port !== '3252' || base.username || base.password) {
  throw new Error('local_loopback_origin_required');
}
if ((!sessionCookie || !/^noro_data_sid=[A-Za-z0-9._~-]+$/.test(sessionCookie)) && !apiKey) {
  throw new Error('verified_local_session_or_api_key_required');
}

// Names and dispositions are from Claude's archive. Disabled tools remain
// discoverable with an explicit reason and can never reach a sending/payment route.
const tools = [
  ['create_campaign', 'ADAPTED: create a local N0RO campaign draft by name only. Claude website research and budget parameters are not implemented. Sends nothing.', { name: 'string' }],
  ['get_icp', 'Requires a Leads entitlement; reads the caller’s saved ICPs.', {}],
  ['approve_icp', 'Approve an existing ICP only with its current digest and explicit confirmation.', { icp_id: 'string', content_hash: 'string', confirm: 'boolean' }],
  ['list_prospects', 'Read caller-owned persisted N0RO Leads records.', {}],
  ['leads_draft', 'Prepare an evidence-backed local outreach draft through the existing N0RO service. Explicit confirmation is required; this does not send.', { lead_id: 'string', campaign_id: 'string', icp_id: 'string', idempotency_key: 'string', confirm: 'boolean' }],
  ['pause_campaign', 'Disable an existing caller-owned outreach campaign through N0RO.', { campaign_id: 'string' }],
  ['get_stats', 'Read existing N0RO campaign analytics.', { campaign_id: 'string' }],
  ['list_replies', 'Read caller-owned reply summaries from the N0RO console.', { campaign_id: 'string' }],
  ['get_credits', 'Read the authenticated N0RO account’s current credits.', {}],
].map(([name, description, required]) => ({
  name,
  description,
  inputSchema: { type: 'object', properties: Object.fromEntries(Object.entries(required).map(([key, type]) => [key, { type }])), additionalProperties: true },
  required: Object.keys(required),
}));
const disabledTools = new Set(['preview_emails', 'approve_first_batch', 'launch_campaign', 'send_reply', 'book_meeting', 'reallocate_budget', 'top_up']);

function error(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function callNoro(path, { method = 'POST', body } = {}) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: {
      Cookie: sessionCookie,
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      Origin: base.origin,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      'X-Request-Id': `mcp-${crypto.randomUUID()}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  const data = await response.json().catch(() => ({ code: 'invalid_noro_response' }));
  return { status: response.status, data };
}

async function dispatchTool(name, args) {
  if (['accountId', 'tenantId', 'authorization', 'actor'].some((key) => Object.hasOwn(args, key))) {
    throw new Error('caller_identity_is_server_verified');
  }
  if (['preview_emails', 'approve_first_batch', 'launch_campaign', 'send_reply', 'book_meeting', 'reallocate_budget', 'top_up'].includes(name)) {
    return { status: 'BLOCKED', reason: 'outside_local_safety_boundary; no external action performed' };
  }
  let result;
  switch (name) {
    case 'create_campaign':
      result = await callNoro('/api/noro-data/console', { body: { action: 'gtm_create', name: String(args.name ?? 'Local campaign draft') } });
      break;
    case 'get_icp':
      result = await callNoro('/api/noro-data/console', { body: { action: 'intel', resource: 'leads/icps', method: 'GET', input: {} } });
      break;
    case 'approve_icp':
      result = await callNoro('/api/v1/noro-data/leads/pipeline', { body: { action: 'icp_approve', icpId: args.icp_id, contentHash: args.content_hash, confirm: args.confirm === true } });
      break;
    case 'list_prospects':
      result = await callNoro('/api/v1/noro-data/leads/pipeline', { body: { action: 'list' } });
      break;
    case 'leads_draft':
      if (args.confirm !== true) throw new Error('explicit_confirmation_required');
      result = await callNoro('/api/v1/noro-data/leads/pipeline', { body: { action: 'draft', leadId: args.lead_id, campaignId: args.campaign_id, icpId: args.icp_id, idempotencyKey: args.idempotency_key, confirm: true } });
      break;
    case 'pause_campaign':
      result = await callNoro('/api/v1/noro-data/outreach', { body: { action: 'disable', campaignId: args.campaign_id } });
      break;
    case 'get_stats':
      result = await callNoro(`/api/v1/noro-data/outreach?action=analytics&campaignId=${encodeURIComponent(String(args.campaign_id ?? ''))}`, { method: 'GET' });
      break;
    case 'list_replies': {
      const consoleResult = await callNoro('/api/noro-data/console', { body: { action: 'gtm_list' } });
      result = { status: consoleResult.status, data: { ...consoleResult.data, result: { inbox: consoleResult.data.result?.inbox ?? [] } } };
      break;
    }
    case 'get_credits':
      result = await callNoro('/api/noro-data/console', { method: 'GET' });
      break;
    default:
      throw new Error('unknown_tool');
  }
  if (result.status >= 400 || result.data?.ok === false) {
    const code = result.data?.data?.code ?? result.data?.result?.code ?? result.data?.code ?? 'request_failed';
    throw new Error(`noro_${result.status}:${code}`);
  }
  return result.data;
}

async function handle(message) {
  if (!message || message.jsonrpc !== '2.0' || !Object.hasOwn(message, 'id')) return null;
  const { id, method, params = {} } = message;
  try {
    if (method === 'initialize') return { jsonrpc: '2.0', id, result: { protocolVersion: params.protocolVersion ?? '2025-03-26', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'noro-leads-local', version: '1.0.0' }, instructions: 'Local stdio N0RO Leads bridge. Caller identity comes from the verified N0RO session cookie or account API key. Disabled and undiscoverable: preview_emails, approve_first_batch, launch_campaign, send_reply, book_meeting, reallocate_budget, top_up. No sending, booking, paid AI, or billing actions are available.' } };
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: tools.map(({ required, ...tool }) => ({ ...tool, inputSchema: { ...tool.inputSchema, required } })) } };
    if (method === 'tools/call') {
      if (disabledTools.has(params.name)) return { jsonrpc: '2.0', id, result: { isError: true, structuredContent: { status: 'BLOCKED', reason: 'tool_disabled_by_local_safety_policy' }, content: [{ type: 'text', text: JSON.stringify({ status: 'BLOCKED', reason: 'tool_disabled_by_local_safety_policy' }) }] } };
      const tool = tools.find((candidate) => candidate.name === params.name);
      if (!tool) return error(id, -32602, 'unknown_tool');
      const value = await dispatchTool(params.name, params.arguments ?? {});
      const isBlocked = value?.status === 'BLOCKED';
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, ...(isBlocked ? { isError: true } : {}) } };
    }
    if (method.startsWith('notifications/')) return null;
    return error(id, -32601, 'method_not_found');
  } catch (cause) {
    const messageText = cause instanceof Error ? cause.message : 'request_failed';
    return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ code: messageText }) }] } };
  }
}

const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  if (!line.trim()) continue;
  let message;
  try { message = JSON.parse(line); } catch { process.stdout.write(`${JSON.stringify(error(null, -32700, 'parse_error'))}\n`); continue; }
  const response = await handle(message);
  if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
}
