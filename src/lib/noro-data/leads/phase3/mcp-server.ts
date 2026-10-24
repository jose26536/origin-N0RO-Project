import { MCP_TOOLS } from './mcp';

/** Stateless MCP Streamable HTTP endpoint (JSON responses, no SSE). Tool calls run through the same phase3 handler as the
 * REST pipeline, so API-key auth, tenant scoping, scopes, kill switches and rate limits are identical. */
export const MCP_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
type CallTool = (action: string, args: Record<string, unknown>, authorization: string, requestId: string) => Promise<{ status: number; body: unknown }>;
type Rpc = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };

const id = { type: 'string', maxLength: 200 };
const confirm = { type: 'boolean', const: true, description: 'Must be true: the operator explicitly confirms this action.' };
const SCHEMAS: Record<string, { description: string; inputSchema: Record<string, unknown> }> = {
  leads_draft: { description: 'Create an evidence-backed outreach draft for a qualified lead. Drafts are never sent by this tool.', inputSchema: { type: 'object', properties: { leadId: id, campaignId: id, icpId: id, idempotencyKey: id, confirm }, required: ['leadId', 'campaignId', 'icpId', 'idempotencyKey', 'confirm'], additionalProperties: false } },
  leads_company_context: { description: 'Load sourced company context (identity, catalogue signals, provenance) for a company in your workspace.', inputSchema: { type: 'object', properties: { companyId: id }, required: ['companyId'], additionalProperties: false } },
  leads_research: { description: 'Research one company against an approved ICP and record the qualification result with provenance.', inputSchema: { type: 'object', properties: { companyId: id, icpId: id }, required: ['companyId'], additionalProperties: false } },
  leads_list: { description: 'List qualified leads in your workspace with status, blockers and contact provenance.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  leads_icp_approve: { description: 'Approve an exact ICP version (bound to its content hash).', inputSchema: { type: 'object', properties: { icpId: id, contentHash: id, confirm }, required: ['icpId', 'contentHash', 'confirm'], additionalProperties: false } },
  leads_suppress: { description: 'Suppress a company so no lead or draft is produced for it.', inputSchema: { type: 'object', properties: { companyId: id, confirm }, required: ['companyId', 'confirm'], additionalProperties: false } },
  leads_business_profile: { description: 'Read a public business website (robots-respecting) and summarise what the business sells.', inputSchema: { type: 'object', properties: { url: { type: 'string', maxLength: 2048 } }, required: ['url'], additionalProperties: false } },
};
const blocked = { type: 'object', properties: {}, additionalProperties: true };

export const mcpToolList = () => MCP_TOOLS.map(t => t.mode === 'REAL_BACKEND'
  ? { name: t.name, ...SCHEMAS[t.name], annotations: { readOnlyHint: ['context', 'list', 'business_profile'].includes(t.action), openWorldHint: t.action === 'business_profile' } }
  : { name: t.name, description: 'BLOCKED: requires provider rights, credentials or production authorization that are not in place. Calls return a BLOCKED result.', inputSchema: blocked });

const rpc = (rid: unknown, body: { result: unknown } | { error: { code: number; message: string; data?: unknown } }) => ({ jsonrpc: '2.0', id: rid ?? null, ...body });

export async function handleMcp(request: Request, callTool: CallTool, requestId: string): Promise<Response> {
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Request-Id': requestId, ...headers } });
  const origin = request.headers.get('origin'), host = request.headers.get('host') ?? new URL(request.url).host;
  let originHost: string | null = null;
  if (origin) try { originHost = new URL(origin).host.toLowerCase(); } catch { originHost = ''; }
  if (origin && originHost !== host.toLowerCase()) return json(403, rpc(null, { error: { code: -32600, message: 'forbidden_origin' } }));
  if (request.method !== 'POST') return json(405, rpc(null, { error: { code: -32600, message: 'method_not_allowed' } }), { Allow: 'POST' });
  const authorization = request.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json(401, rpc(null, { error: { code: -32001, message: 'unauthorized' } }), { 'WWW-Authenticate': 'Bearer' });
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 16384) return json(413, rpc(null, { error: { code: -32600, message: 'payload_too_large' } }));
  let message: Rpc;
  try { message = JSON.parse(raw); } catch { return json(400, rpc(null, { error: { code: -32700, message: 'parse_error' } })); }
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return json(400, rpc(null, { error: { code: -32600, message: 'invalid_request' } }));
  if (message.id === undefined) return new Response(null, { status: 202, headers: { 'X-Request-Id': requestId } });
  const params = (message.params && typeof message.params === 'object' ? message.params : {}) as Record<string, unknown>;
  switch (message.method) {
    case 'initialize': {
      // Credentials are checked on initialize too, so a client learns about a bad key before listing tools.
      const probe = await callTool('list', {}, authorization, requestId);
      if (probe.status === 401) return json(401, rpc(message.id, { error: { code: -32001, message: 'unauthorized' } }), { 'WWW-Authenticate': 'Bearer' });
      const requested = String(params.protocolVersion ?? ''), protocolVersion = MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
      return json(200, rpc(message.id, { result: { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'noro-leads', version: '1.0.0' }, instructions: 'N0RO Leads tools. Tenant comes from the API key only. Drafts are never sent by these tools; sending requires separate in-app approval.' } }));
    }
    case 'ping': return json(200, rpc(message.id, { result: {} }));
    case 'tools/list': return json(200, rpc(message.id, { result: { tools: mcpToolList() } }));
    case 'tools/call': {
      const name = String(params.name ?? ''), tool = MCP_TOOLS.find(t => t.name === name), args = (params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {}) as Record<string, unknown>;
      if (!tool) return json(200, rpc(message.id, { error: { code: -32602, message: 'unknown_tool' } }));
      if ('accountId' in args || 'authorization' in args) return json(200, rpc(message.id, { result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ code: 'mcp_cannot_select_tenant' }) }], structuredContent: { code: 'mcp_cannot_select_tenant' } } }));
      const { status, body } = await callTool(tool.action, args, authorization, requestId);
      if (status === 401) return json(401, rpc(message.id, { error: { code: -32001, message: 'unauthorized' } }), { 'WWW-Authenticate': 'Bearer' });
      const data = body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : body, structured = data && typeof data === 'object' && !Array.isArray(data) ? data : { items: data };
      return json(200, rpc(message.id, { result: { isError: status >= 400, content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: { httpStatus: status, ...structured as Record<string, unknown> } } }));
    }
    default: return json(200, rpc(message.id, { error: { code: -32601, message: 'method_not_found' } }));
  }
}
