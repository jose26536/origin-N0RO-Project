import { createHash, timingSafeEqual } from "node:crypto";

export const SMARTLEAD_EVENTS = ["EMAIL_SENT", "EMAIL_REPLY", "EMAIL_BOUNCE", "LEAD_UNSUBSCRIBED", "CAMPAIGN_STATUS_CHANGED"] as const;
export type SmartleadEventType = typeof SMARTLEAD_EVENTS[number];
/** Trusted server configuration, never taken from webhook account IDs or query parameters. */
export type SmartleadConnection = { id: string; accountId: string; campaignMap: Record<string, string> };
export type SmartleadObservation = { eventType: SmartleadEventType; campaignId: string; recipient: string | null; sender: string | null; sequence: number | null; messageId: string | null; occurredAt: string | null; campaignStatus: string | null };
export class SmartleadError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}
const id = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_.@:-]{1,200}$/.test(v) ? v : typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? String(v) : null;
const email = (v: unknown) => typeof v === "string" && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(v) && v.length <= 254 ? v.toLowerCase() : null;
export function smartleadConnections(env: NodeJS.ProcessEnv = process.env): SmartleadConnection[] {
  if (!env.NORO_SMARTLEAD_WEBHOOK_CONNECTIONS) return [];
  try {
    const rows: SmartleadConnection[] = JSON.parse(env.NORO_SMARTLEAD_WEBHOOK_CONNECTIONS);
    if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw Error();
    const ids = new Set<string>(), remoteCampaigns = new Set<string>(), mappings = new Set<string>();
    for (const row of rows) {
      if (!row || !id(row.id) || !id(row.accountId) || !row.campaignMap || Array.isArray(row.campaignMap) || typeof row.campaignMap !== "object" || !Object.keys(row.campaignMap).length || ids.has(row.id)) throw Error();
      if (Object.entries(row.campaignMap).some(([remote, local]) => !id(remote) || !id(local))) throw Error();
      for (const local of Object.values(row.campaignMap)) { const key = `${row.accountId}/${local}`; if (mappings.has(key)) throw Error(); mappings.add(key); }
      for (const remote of Object.keys(row.campaignMap)) { if (remoteCampaigns.has(remote)) throw Error(); remoteCampaigns.add(remote); }
      ids.add(row.id);
    }
    return rows;
  } catch { throw new SmartleadError("smartlead_configuration_invalid", 503); }
}
/** A server-held URL bearer token; never log the URL or token. */
export function authenticateSmartlead(token: string | null, env: NodeJS.ProcessEnv = process.env) {
  const expected = env.SMARTLEAD_WEBHOOK_TOKEN;
  // Require a URL-safe token containing at least 256 bits when generated randomly.
  if (!expected || !/^[A-Za-z0-9_-]{43,256}$/.test(expected)) throw new SmartleadError("smartlead_webhook_unconfigured", 503);
  if (!token || !/^[A-Za-z0-9_-]{43,256}$/.test(token)) throw new SmartleadError("invalid_smartlead_token", 401);
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(hash(token), hash(expected))) throw new SmartleadError("invalid_smartlead_token", 401);
}
function canonical(value: unknown, depth = 0): string {
  if (depth > 32) throw new SmartleadError("payload_nesting_too_deep", 400);
  if (Array.isArray(value)) return `[${value.map(v => canonical(v, depth + 1)).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k], depth + 1)}`).join(",")}}`;
  return JSON.stringify(value);
}
export const smartleadPayloadHash = (value: unknown) => createHash("sha256").update(canonical(value)).digest("hex");
/** Body text, reply content and custom fields are deliberately not retained. */
export function parseSmartlead(payload: unknown): SmartleadObservation | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new SmartleadError("invalid_smartlead_payload", 400);
  const p = payload as Record<string, unknown>;
  if (typeof p.event_type !== "string") throw new SmartleadError("event_type_required", 400);
  if (!SMARTLEAD_EVENTS.includes(p.event_type as SmartleadEventType)) return null;
  const eventType = p.event_type as SmartleadEventType, campaignId = id(p.campaign_id);
  if (!campaignId) throw new SmartleadError("campaign_id_required", 400);
  const field = eventType === "EMAIL_SENT" ? "time_sent" : eventType === "EMAIL_REPLY" ? "time_replied" : eventType === "EMAIL_BOUNCE" ? "time_bounced" : "timestamp";
  const date = p[field] ?? p.created_at;
  if (date != null && (typeof date !== "string" || !Number.isFinite(Date.parse(date)) || !/(?:Z|[+-]\d{2}:\d{2})$/.test(date))) throw new SmartleadError("invalid_event_timestamp", 400);
  const occurredAt = typeof date === "string" ? new Date(date).toISOString() : null;
  if ((eventType === "EMAIL_SENT" || eventType === "EMAIL_REPLY") && !occurredAt) throw new SmartleadError("event_timestamp_required", 400);
  const recipient = email(eventType === "LEAD_UNSUBSCRIBED" ? p.lead_email : p.to_email), sender = email(p.from_email);
  if (p.from_email != null && !sender) throw new SmartleadError("invalid_sender", 400);
  if (eventType !== "CAMPAIGN_STATUS_CHANGED" && !recipient) throw new SmartleadError("recipient_required", 400);
  const sequence = p.sequence_number == null ? null : p.sequence_number;
  if (sequence != null && (typeof sequence !== "number" || !Number.isInteger(sequence) || sequence < 1 || sequence > 3)) throw new SmartleadError("invalid_sequence_number", 400);
  const messageId = p.message_id == null ? null : id(p.message_id);
  if (p.message_id != null && !messageId) throw new SmartleadError("invalid_message_id", 400);
  if (eventType === "EMAIL_SENT" && (!sender || !messageId || !sequence)) throw new SmartleadError("sent_correlation_fields_required", 400);
  if (eventType === "EMAIL_REPLY" && (!sender || !sequence)) throw new SmartleadError("reply_correlation_fields_required", 400);
  const campaignStatus = eventType === "CAMPAIGN_STATUS_CHANGED" && typeof (p.status ?? p.campaign_status) === "string" ? String(p.status ?? p.campaign_status).toUpperCase() : null;
  if (eventType === "CAMPAIGN_STATUS_CHANGED" && !["ACTIVE", "PAUSED", "STOPPED", "ARCHIVED", "DRAFTED", "COMPLETED"].includes(campaignStatus ?? "")) throw new SmartleadError("campaign_status_required", 400);
  return { eventType, campaignId, recipient, sender, sequence: sequence as number | null, messageId, occurredAt, campaignStatus };
}
/** Read-only provider adapter. No send, launch, lead-import or campaign mutation methods. */
export class SmartleadProvider {
  constructor(private readonly apiKey: string, private readonly fetcher: typeof fetch = fetch) {}
  async getCampaign(campaignId: string) {
    if (!this.apiKey) throw new SmartleadError("smartlead_api_key_required", 503);
    if (!/^\d+$/.test(campaignId)) throw new SmartleadError("invalid_campaign_id", 400);
    let response: Response;
    try { response = await this.fetcher(`https://server.smartlead.ai/api/v1/campaigns/${campaignId}?api_key=${encodeURIComponent(this.apiKey)}`, { method: "GET", signal: AbortSignal.timeout(10000), cache: "no-store" }); }
    catch { throw new SmartleadError("smartlead_read_failed", 502); }
    if (!response.ok) throw new SmartleadError("smartlead_read_failed", 502);
    const value = await response.json();
    return { provider: "smartlead", id: value.id, name: value.name ?? null, status: value.status ?? null };
  }
}
