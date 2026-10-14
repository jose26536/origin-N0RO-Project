import type { OutreachService } from "./service";
import { authenticateSmartlead, parseSmartlead, smartleadConnections, smartleadPayloadHash, SmartleadError } from "./smartlead";
import { logRequest } from "../../obs/log";
import { resolveRequestId } from "../http";
export async function handleSmartleadWebhook(service: OutreachService, raw: string, headers: { token: string | null; eventId: string | null }, env: NodeJS.ProcessEnv = process.env) {
  try {
    if (Buffer.byteLength(raw) > 1048576) throw new SmartleadError("payload_too_large", 413);
    if (env.NODE_ENV === "production" && !env.NORO_DATA_ROOT) throw new SmartleadError("smartlead_durable_storage_required", 503);
    authenticateSmartlead(headers.token, env);
    const connections = smartleadConnections(env);
    if (!connections.length) throw new SmartleadError("smartlead_webhook_unconfigured", 503);
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new SmartleadError("invalid_json", 400); }
    const observation = parseSmartlead(payload);
    if (!observation) return { status: 202, body: { ok: true, ignored: true, reason: "unsupported_smartlead_event" } };
    const connection = connections.find(c => Object.hasOwn(c.campaignMap, observation.campaignId));
    if (!connection) throw new SmartleadError("smartlead_campaign_unmapped", 503);
    if (headers.eventId != null && !/^[a-zA-Z0-9_.:-]{1,200}$/.test(headers.eventId)) throw new SmartleadError("invalid_event_id", 400);
    const hash = smartleadPayloadHash(payload), eventId = `smartlead/${connection.id}/${headers.eventId ?? hash}`;
    const result = await service.smartleadFeedback(connection, observation, eventId, hash);
    return { status: 200, body: { ok: true, ...result } };
  } catch (error) {
    if (error instanceof SmartleadError) return { status: error.status, body: { ok: false, code: error.code } };
    const code = error instanceof Error ? error.message : "";
    const conflicts = ["smartlead_event_id_conflict", "smartlead_approved_message_required", "smartlead_provider_binding_conflict", "smartlead_sender_mismatch", "smartlead_message_id_mismatch"];
    if (conflicts.includes(code)) return { status: 409, body: { ok: false, code } };
    if (code === "invalid_event_timestamp" || code === "smartlead_event_predates_draft") return { status: 400, body: { ok: false, code } };
    // Unmapped/racing records and durable store failures are retryable. Never expose credentials or payloads.
    return { status: 503, body: { ok: false, code: "smartlead_event_retry_required" } };
  }
}
export async function serveSmartleadWebhook(request: Request, service: OutreachService, env: NodeJS.ProcessEnv = process.env) {
  const requestId = resolveRequestId(request.headers.get("x-request-id")), start = Date.now();
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return Response.json({ ok: false, code: "json_required", requestId }, { status: 415 });
    if (Number(request.headers.get("content-length") ?? 0) > 1048576) return Response.json({ ok: false, code: "payload_too_large", requestId }, { status: 413 });
    // Bound memory even when Content-Length is absent or dishonest.
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = []; let length = 0;
    if (reader) try { for (;;) { const {done,value} = await reader.read(); if(done)break; length += value.byteLength; if(length>1048576){await reader.cancel();return Response.json({ok:false,code:"payload_too_large",requestId},{status:413});} chunks.push(value); } } finally { reader.releaseLock(); }
    const raw = Buffer.concat(chunks).toString("utf8");
    const result = await handleSmartleadWebhook(service, raw, { token: (() => { const tokens = new URL(request.url).searchParams.getAll("token"); return tokens.length === 1 ? tokens[0] : null; })(), eventId: request.headers.get("x-request-id") }, env);
    logRequest({requestId,method:"POST",path:"/api/webhooks/smartlead",action:result.status===200?"smartlead_webhook_recorded":"smartlead_webhook_rejected",durationMs:Date.now()-start});
    return Response.json({ ...result.body, requestId }, { status: result.status, headers: {"x-request-id":requestId} });
  } catch { return Response.json({ok:false,code:"smartlead_event_retry_required",requestId},{status:503}); }
}
