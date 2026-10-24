import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { getSuppression } from "../unsubscribe";
import { OutreachRepository } from "./repository";
import type { OutreachState } from "./types";

/** One operator-approved delivery test to an inbox the owner configured. This is not outreach: it never targets a
 * researched contact, and the controlled cold-outreach path stays blocked independently. */
export const TEST_DELIVERY_LEDGER = "deployment-test-delivery";

export type SenderCheck = {
  checkedAt: string; domain: string | null; method: "resend_domains_api" | "dns_only" | "not_run";
  resendDomainStatus: string | null; spf: boolean; dkim: boolean; dmarc: boolean; passed: boolean; blockers: string[]; warnings: string[];
};
export type TestDeliveryStatus = "PREPARED" | "APPROVED" | "SENDING" | "PROVIDER_ACCEPTED" | "PROVIDER_REJECTED" | "AMBIGUOUS";
export type TestDeliveryRecord = {
  id: string; accountId: string; recipient: string; from: string; subject: string; body: string; digest: string; idempotencyKey: string;
  preparedAt: string; status: TestDeliveryStatus; approvedAt: string | null; approvedDigest: string | null;
  senderCheck: SenderCheck | null; sendingAt: string | null; providerCalls: number; providerMessageId: string | null; acceptedAt: string | null; error: string | null;
  delivery: { lastEvent: string | null; checkedAt: string | null; error: string | null };
  receipt: { confirmedAt: string; method: "owner_attestation" } | null;
};
export type TestDeliveryTransport = (input: { from: string; to: string; subject: string; text: string; idempotencyKey: string; tag: string }) =>
  Promise<{ ok: true; id: string } | { ok: false; statusCode: number | null; message: string }>;
export type TestDeliveryDeps = {
  env: NodeJS.ProcessEnv; clock: () => number; ledger: OutreachRepository; outreach: OutreachRepository;
  transport: TestDeliveryTransport; senderCheck: (env: NodeJS.ProcessEnv) => Promise<SenderCheck>;
  emailStatus: (id: string, env: NodeJS.ProcessEnv) => Promise<{ lastEvent: string | null; error: string | null }>;
  suppressed: (accountId: string, email: string) => Promise<boolean>;
};

const SENDER_CHECK_MAX_AGE_MS = 3_600_000;
/** Provider responses that prove the message was not accepted. Everything else after the request starts is ambiguous. */
const DEFINITIVE_REJECTIONS = new Set([400, 401, 403, 404, 422]);
const normal = (s: string | undefined) => s?.trim() ?? "";
const emailOf = (from: string) => from.match(/<([^<>\s]+@[^<>\s]+)>\s*$/)?.[1] ?? (/^[^<>\s]+@[^<>\s]+$/.test(from) ? from : null);
export const digestOf = (r: Pick<TestDeliveryRecord, "recipient" | "from" | "subject" | "body">) =>
  createHash("sha256").update(JSON.stringify([r.recipient, r.from, r.subject, r.body])).digest("hex");

export function testDeliveryConfig(env: NodeJS.ProcessEnv) {
  const recipient = normal(env.NORO_OUTREACH_TEST_RECIPIENT).toLowerCase(), from = normal(env.RESEND_FROM || env.EMAIL_FROM), postal = normal(env.NORO_OUTREACH_POSTAL_ADDRESS);
  const operator = normal(env.NORO_OUTREACH_TEST_OPERATOR_EMAIL).toLowerCase();
  const blockers: string[] = [];
  if (env.NORO_OUTREACH_TEST_DELIVERY_ENABLED !== "true") blockers.push("test_delivery_disabled");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) blockers.push("test_recipient_not_configured");
  if (!operator) blockers.push("test_operator_not_configured");
  if (normal(env.RESEND_API_KEY).length < 12) blockers.push("resend_api_key_missing");
  if (!from || !emailOf(from)) blockers.push("resend_from_missing");
  if (postal.length < 12) blockers.push("postal_address_required");
  return { recipient, from, postal, operator, blockers };
}

/** Truthful identity, the reason for the message and the sender's postal address. No personalization, links or tracking. */
export function composeTestMessage(id: string, from: string, postal: string) {
  const reference = id.slice(-8).toUpperCase();
  return {
    subject: `N0RO delivery test ${reference}`,
    body: [
      "This is a one-time delivery test from N0RO (https://n0ro.com).",
      "",
      "The owner of this inbox asked N0RO to send exactly one test message here to confirm that email from the N0RO outreach system is delivered. It is not marketing and was not sent to any researched contact.",
      "",
      `Reference: ${reference}`,
      `Sender: ${from}`,
      `Postal address: ${postal}`,
      "",
      "N0RO software allows only this one test message to this address. No further messages will be sent.",
    ].join("\n"),
  };
}

const publicView = (r: TestDeliveryRecord | undefined) => r ? {
  ...r, idempotencyKey: undefined, approvalCurrent: r.approvedDigest === r.digest,
  deliveryState: r.receipt ? "INBOX_RECEIPT_CONFIRMED_BY_OWNER" : r.delivery.lastEvent === "delivered" ? "PROVIDER_REPORTED_DELIVERED" : r.status === "PROVIDER_ACCEPTED" ? "PROVIDER_ACCEPTED" : r.status,
} : null;

export type TestDeliveryLedger = OutreachState & { testDelivery?: TestDeliveryRecord };

export class TestDeliveryService {
  constructor(readonly deps: TestDeliveryDeps) {}
  private read() { return this.deps.ledger.read(TEST_DELIVERY_LEDGER) as Promise<TestDeliveryLedger>; }
  private tx<T>(run: (state: TestDeliveryLedger, checkpoint: () => Promise<void>) => Promise<T>) { return this.deps.ledger.transaction(TEST_DELIVERY_LEDGER, (state, checkpoint) => run(state as TestDeliveryLedger, checkpoint)); }
  private now() { return new Date(this.deps.clock()).toISOString(); }
  private own(r: TestDeliveryRecord | undefined, accountId: string) { if (!r || r.accountId !== accountId) throw Error("test_delivery_not_found"); return r; }

  async status(accountId: string) {
    const config = testDeliveryConfig(this.deps.env), state = await this.read(), r = state.testDelivery;
    return { config: { blockers: config.blockers, recipient: config.recipient || null, from: config.from || null, postalAddressConfigured: config.postal.length >= 12 }, record: r && r.accountId === accountId ? publicView(r) : null, usedByAnotherAccount: Boolean(r && r.accountId !== accountId) };
  }

  async checkSender() { return this.deps.senderCheck(this.deps.env); }

  async prepare(accountId: string) {
    const config = testDeliveryConfig(this.deps.env);
    if (config.blockers.length) throw Error(config.blockers[0]);
    return this.tx(async state => {
      const prior = state.testDelivery;
      if (prior && prior.providerCalls > 0) throw Error("test_delivery_already_used");
      if (prior && prior.accountId !== accountId) throw Error("test_delivery_not_found");
      const id = `td_${randomBytes(8).toString("hex")}`, message = composeTestMessage(id, config.from, config.postal);
      const record: TestDeliveryRecord = { id, accountId, recipient: config.recipient, from: config.from, ...message, digest: "", idempotencyKey: `noro-test-delivery/${id}`, preparedAt: this.now(), status: "PREPARED", approvedAt: null, approvedDigest: null, senderCheck: null, sendingAt: null, providerCalls: 0, providerMessageId: null, acceptedAt: null, error: null, delivery: { lastEvent: null, checkedAt: null, error: null }, receipt: null };
      record.digest = digestOf(record); state.testDelivery = record;
      return publicView(record);
    });
  }

  async approve(accountId: string, id: string, digest: string, confirm: boolean) {
    if (confirm !== true) throw Error("explicit_approval_required");
    return this.tx(async state => {
      const r = this.own(state.testDelivery, accountId);
      if (r.id !== id) throw Error("test_delivery_not_found");
      if (r.status !== "PREPARED") throw Error("test_delivery_not_awaiting_approval");
      if (digest !== r.digest || digestOf(r) !== r.digest) throw Error("approval_digest_mismatch");
      Object.assign(r, { status: "APPROVED", approvedAt: this.now(), approvedDigest: r.digest });
      return publicView(r);
    });
  }

  /** Every gate is re-checked here; the provider is called at most once per deployment and never retried. */
  async send(accountId: string, id: string, execute: boolean) {
    if (execute !== true) throw Error("explicit_execution_required");
    const config = testDeliveryConfig(this.deps.env);
    const preflight = await this.read(), current = this.own(preflight.testDelivery, accountId);
    if (current.id !== id) throw Error("test_delivery_not_found");
    if (current.status === "APPROVED" && !config.blockers.length) {
      const sender = await this.deps.senderCheck(this.deps.env);
      const outreach = await this.deps.outreach.read(accountId), recipient = current.recipient;
      const researched = outreach.messages.some(m => m.recipient.toLowerCase() === recipient || m.target.email.toLowerCase() === recipient) || Boolean(outreach.phase3?.leads.some(l => l.email?.toLowerCase() === recipient));
      const suppressed = outreach.suppressions.some(s => s.email.toLowerCase() === recipient) || await this.deps.suppressed(accountId, recipient);
      return this.tx(async (state, checkpoint) => {
        const r = this.own(state.testDelivery, accountId);
        if (r.id !== id || r.status !== "APPROVED") throw Error(r.status === "SENDING" ? "test_delivery_outcome_ambiguous" : "test_delivery_not_approved");
        const refusal = r.providerCalls > 0 ? "test_delivery_already_used"
          : r.approvedDigest !== r.digest || digestOf(r) !== r.digest ? "approval_digest_mismatch"
          : r.recipient !== config.recipient || r.from !== config.from ? "test_delivery_config_changed"
          : researched ? "test_recipient_is_researched_contact"
          : suppressed ? "CONTACT_SUPPRESSED"
          : !sender.passed ? `sender_not_verified:${sender.blockers.join(",")}`
          : this.deps.clock() - Date.parse(sender.checkedAt) > SENDER_CHECK_MAX_AGE_MS ? "sender_check_stale" : null;
        r.senderCheck = sender;
        if (refusal) { r.error = refusal; return { refused: refusal, record: publicView(r) }; }
        Object.assign(r, { status: "SENDING", sendingAt: this.now(), providerCalls: r.providerCalls + 1, error: null });
        await checkpoint();
        let outcome: Awaited<ReturnType<TestDeliveryTransport>> | null = null;
        try { outcome = await this.deps.transport({ from: r.from, to: r.recipient, subject: r.subject, text: r.body, idempotencyKey: r.idempotencyKey, tag: r.id }); } catch { outcome = null; }
        if (outcome?.ok) Object.assign(r, { status: "PROVIDER_ACCEPTED", providerMessageId: outcome.id, acceptedAt: this.now() });
        else if (outcome && outcome.statusCode !== null && DEFINITIVE_REJECTIONS.has(outcome.statusCode)) Object.assign(r, { status: "PROVIDER_REJECTED", error: `provider_rejected_${outcome.statusCode}` });
        else Object.assign(r, { status: "AMBIGUOUS", error: outcome ? `provider_outcome_unknown_${outcome.statusCode ?? "network"}` : "provider_outcome_unknown" });
        return { refused: null, record: publicView(r) };
      });
    }
    if (current.status === "SENDING") {
      // A crash between the durable SENDING checkpoint and the provider response leaves the outcome unknown. Never resend.
      return this.tx(async state => { const r = this.own(state.testDelivery, accountId); if (r.status === "SENDING") Object.assign(r, { status: "AMBIGUOUS", error: "provider_outcome_unknown_after_restart" }); return { refused: "test_delivery_outcome_ambiguous", record: publicView(r) }; });
    }
    throw Error(config.blockers[0] ?? (current.providerCalls > 0 ? "test_delivery_already_used" : "test_delivery_not_approved"));
  }

  async refreshDelivery(accountId: string, id: string) {
    const before = this.own((await this.read()).testDelivery, accountId);
    if (before.id !== id || !before.providerMessageId) throw Error("test_delivery_not_accepted");
    const observed = await this.deps.emailStatus(before.providerMessageId, this.deps.env);
    return this.tx(async state => { const r = this.own(state.testDelivery, accountId); r.delivery = { ...observed, checkedAt: this.now() }; return publicView(r); });
  }

  /** The owner's statement that the message is in the inbox. N0RO cannot observe the inbox itself. */
  async confirmReceipt(accountId: string, id: string, confirm: boolean) {
    if (confirm !== true) throw Error("explicit_confirmation_required");
    return this.tx(async state => {
      const r = this.own(state.testDelivery, accountId);
      if (r.id !== id || r.status !== "PROVIDER_ACCEPTED") throw Error("test_delivery_not_accepted");
      r.receipt ??= { confirmedAt: this.now(), method: "owner_attestation" };
      return publicView(r);
    });
  }
}

export async function checkResendSender(env: NodeJS.ProcessEnv, deps: { fetch: typeof fetch; resolveTxt: (name: string) => Promise<string[][]> } = { fetch, resolveTxt }): Promise<SenderCheck> {
  const from = normal(env.RESEND_FROM || env.EMAIL_FROM), domain = emailOf(from)?.split("@")[1]?.toLowerCase() ?? null, key = normal(env.RESEND_API_KEY);
  const result: SenderCheck = { checkedAt: new Date().toISOString(), domain, method: "not_run", resendDomainStatus: null, spf: false, dkim: false, dmarc: false, passed: false, blockers: [], warnings: [] };
  if (!domain || key.length < 12) { result.blockers.push("sender_unconfigured"); return result; }
  const txt = async (name: string) => { try { return (await deps.resolveTxt(name)).map(r => r.join("")); } catch { return []; } };
  try {
    const listed = await deps.fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    if (listed.ok) {
      result.method = "resend_domains_api";
      const rows = (await listed.json()).data as Array<{ id: string; name: string }> | undefined, row = rows?.find(d => d.name === domain);
      if (!row) result.blockers.push("sender_domain_not_in_resend_account");
      else {
        const detail = await deps.fetch(`https://api.resend.com/domains/${encodeURIComponent(row.id)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
        const data = await detail.json() as { status?: string; records?: Array<{ record?: string; name?: string; type?: string; status?: string }> };
        result.resendDomainStatus = data.status ?? null;
        if (data.status !== "verified") result.blockers.push("resend_domain_not_verified");
        for (const record of data.records ?? []) {
          if (record.status !== "verified" || record.type !== "TXT" || typeof record.name !== "string") continue;
          const values = await txt(record.name.endsWith(domain) ? record.name : `${record.name}.${domain}`);
          if (record.record === "SPF") result.spf ||= values.some(v => v.startsWith("v=spf1"));
          if (record.record === "DKIM") result.dkim ||= values.some(v => /p=\S+/.test(v));
        }
      }
    } else if (listed.status === 401 || listed.status === 403) {
      // A sending-only key cannot read domain status. Check the DNS records Resend publishes for a domain instead.
      result.method = "dns_only"; result.warnings.push("resend_domain_status_unreadable_with_sending_only_key");
      result.dkim = (await txt(`resend._domainkey.${domain}`)).some(v => /p=\S+/.test(v));
      result.spf = (await txt(`send.${domain}`)).some(v => v.startsWith("v=spf1"));
    } else result.blockers.push(`resend_domains_api_${listed.status}`);
  } catch { result.blockers.push("sender_verification_request_failed"); }
  result.dmarc = (await txt(`_dmarc.${domain}`)).some(v => /^v=DMARC1;?/i.test(v) && /(?:^|;)\s*p=(none|quarantine|reject)(?:;|$)/.test(v));
  for (const k of ["spf", "dkim", "dmarc"] as const) if (!result[k]) result.blockers.push(`${k}_not_verified`);
  result.passed = result.blockers.length === 0;
  return result;
}

export const resendTestTransport: TestDeliveryTransport = async input => {
  if (process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === "test") return { ok: false, statusCode: 400, message: "real_transport_forbidden_in_tests" };
  const { Resend } = await import("resend");
  const sent = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: input.from, to: input.to, subject: input.subject, text: input.text, tags: [{ name: "noro_test_delivery", value: input.tag }] }, { idempotencyKey: input.idempotencyKey });
  if (sent.data?.id) return { ok: true, id: sent.data.id };
  const statusCode = (sent.error as { statusCode?: number | null } | null)?.statusCode ?? null;
  return { ok: false, statusCode, message: sent.error?.message ?? "no_message_id" };
};

export async function resendEmailStatus(id: string, env: NodeJS.ProcessEnv) {
  try {
    const response = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${normal(env.RESEND_API_KEY)}` }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { lastEvent: null, error: `resend_emails_api_${response.status}` };
    const data = await response.json() as { last_event?: string };
    return { lastEvent: typeof data.last_event === "string" ? data.last_event : null, error: null };
  } catch { return { lastEvent: null, error: "resend_emails_api_unreachable" }; }
}

export function getTestDeliveryService(env: NodeJS.ProcessEnv = process.env) {
  const root = env.NORO_DATA_ROOT || path.join(process.cwd(), ".noro-data");
  return new TestDeliveryService({
    env, clock: Date.now, ledger: new OutreachRepository(path.join(root, "test-delivery")), outreach: new OutreachRepository(path.join(root, "outreach")),
    transport: resendTestTransport, senderCheck: e => checkResendSender(e), emailStatus: resendEmailStatus,
    suppressed: async (accountId, email) => Boolean(await getSuppression(accountId, email)),
  });
}
