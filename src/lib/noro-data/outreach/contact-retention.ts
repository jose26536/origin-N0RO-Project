import type { OutreachMessage, OutreachState } from "./types";

// Contact data held under a time-limited cache policy (`ttl_cache_noro_owned`, e.g. Hunter at N0RO's 90-day ceiling)
// is removed at expiry from every copy in the account outreach state. Non-contact draft history stays. Opt-out
// suppressions are a separate record and are never touched here. A ttl contact without an expiry is treated as expired.
export const CONTACT_REMOVED = "[contact removed: retention period ended]";
export const RETENTION_LOG_LIMIT = 100;
type Policy = { storagePolicy?: string; expiresAt?: string | null };
type Provenance = { person?: unknown; email?: { email?: string; source?: string; policy?: Policy }; verification?: unknown };
export type RetentionResult = { at: string; leadsPurged: number; messagesRedacted: number; approvalsRevoked: number; copiesScrubbed: number; changed: boolean };

const ttl = (p: Policy | undefined) => p?.storagePolicy === "ttl_cache_noro_owned";
const expired = (p: Policy | undefined, at: number) => ttl(p) && !(p!.expiresAt && Date.parse(p!.expiresAt) > at);
const provenanceOf = (m: OutreachMessage) => (m.target?.provenance ?? null) as Provenance | null;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function scrub(value: unknown, pattern: RegExp, count: { n: number }): unknown {
  if (typeof value === "string") { if (!pattern.test(value)) return value; pattern.lastIndex = 0; count.n++; return value.replace(pattern, CONTACT_REMOVED); }
  if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) value[i] = scrub(value[i], pattern, count); return value; }
  if (value && typeof value === "object") { for (const k of Object.keys(value)) (value as Record<string, unknown>)[k] = scrub((value as Record<string, unknown>)[k], pattern, count); return value; }
  return value;
}

export function enforceContactRetention(state: OutreachState, at = Date.now()): RetentionResult {
  const iso = new Date(at).toISOString(), expiredAddresses = new Set<string>(), freshAddresses = new Set<string>();
  const result: RetentionResult = { at: iso, leadsPurged: 0, messagesRedacted: 0, approvalsRevoked: 0, copiesScrubbed: 0, changed: false };
  for (const lead of state.phase3?.leads ?? []) {
    const policy = lead.contactProvenance?.email.policy, address = (lead.email ?? lead.contactProvenance?.email.email ?? "").toLowerCase();
    if (!lead.contactProvenance && !lead.email) continue;
    if (!ttl(policy)) { if (address) freshAddresses.add(address); continue; }
    if (!expired(policy, at)) { if (address) freshAddresses.add(address); continue; }
    if (address) expiredAddresses.add(address);
    lead.email = null; lead.emailVerificationStatus = "UNKNOWN"; delete lead.contactProvenance;
    lead.status = lead.personId ? "PERSON_FOUND" : "COMPANY_ONLY";
    lead.blockers = [...new Set([...lead.blockers.filter(b => b !== "APPROVED_MATCHING_ICP_REQUIRED"), "CONTACT_CACHE_EXPIRED"])];
    lead.updatedAt = iso; result.leadsPurged++;
  }
  const redacted = new Set<string>(), messages = state.messages ?? [];
  for (const m of messages) {
    const p = provenanceOf(m), address = (m.recipient || m.target?.email || p?.email?.email || "").toLowerCase();
    if (m.contactExpiredAt || !ttl(p?.email?.policy)) { if (address && !m.contactExpiredAt) freshAddresses.add(address); continue; }
    if (!expired(p?.email?.policy, at)) { if (address) freshAddresses.add(address); continue; }
    if (address) expiredAddresses.add(address);
    m.recipient = ""; m.target = { ...m.target, email: "", provenance: { person: p?.person ?? null, contactSource: p?.email?.source ?? m.target?.source ?? null, contactRemovedAt: iso } };
    m.wireBody = null; m.unsubscribeToken = null; m.replyAddress = null; m.contactExpiredAt = iso; m.lastError = "contact_retention_expired";
    if (["APPROVED", "QUEUED"].includes(m.status)) { m.status = "DRAFT"; m.approvalId = null; m.scheduledAt = null; }
    else if (m.status === "SENDING") m.status = "FAILED";
    redacted.add(m.id); result.messagesRedacted++;
  }
  if (redacted.size) {
    const revoked = (state.approvals ?? []).filter(a => a.messageIds.some(id => redacted.has(id)));
    for (const a of revoked) for (const m of messages) if (m.approvalId === a.id && ["APPROVED", "QUEUED"].includes(m.status)) { m.status = "DRAFT"; m.approvalId = null; m.scheduledAt = null; m.lastError = "approval_revoked_contact_retention"; }
    state.approvals = state.approvals.filter(a => !revoked.includes(a));
    result.approvalsRevoked = revoked.length;
  }
  const remove = [...expiredAddresses].filter(a => !freshAddresses.has(a));
  if (remove.length) {
    const pattern = new RegExp(remove.map(escape).join("|"), "gi"), count = { n: 0 };
    for (const m of messages) if (redacted.has(m.id) || m.contactExpiredAt) { m.subject = scrub(m.subject, pattern, count) as string; m.body = scrub(m.body, pattern, count) as string; m.target = scrub(m.target, pattern, count) as OutreachMessage["target"]; m.evidence = scrub(m.evidence, pattern, count); m.explanation = scrub(m.explanation, pattern, count) as string; }
    scrub(state.events ?? [], pattern, count); scrub(state.smartleadReceipts ?? [], pattern, count); scrub(state.approvals ?? [], pattern, count);
    if (state.phase3) { scrub(state.phase3.operations, pattern, count); scrub(state.phase3.replies, pattern, count); scrub(state.phase3.credits, pattern, count); }
    result.copiesScrubbed = count.n;
  }
  result.changed = result.leadsPurged + result.messagesRedacted + result.approvalsRevoked + result.copiesScrubbed > 0;
  if (result.changed) {
    const log = state.retentionLog ?? [];
    log.push({ at: iso, leadsPurged: result.leadsPurged, messagesRedacted: result.messagesRedacted, approvalsRevoked: result.approvalsRevoked, copiesScrubbed: result.copiesScrubbed });
    state.retentionLog = log.slice(-RETENTION_LOG_LIMIT);
  }
  return result;
}

/** A message whose contact data was removed can't be approved or sent until a fresh, lawful lookup replaces it. */
export const contactUsable = (m: OutreachMessage) => !m.contactExpiredAt && !!m.recipient;
