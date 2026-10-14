import { resolveTxt } from "node:dns/promises";
import { detectSenderConfig } from "../sender";
import { COLD_EMAIL_DISPATCH_FROZEN, COLD_EMAIL_FROZEN_CODE } from "./freeze";
/** Server-side read-only checks. Presence of credentials is not sender verification. */
export async function outreachReadiness(env: NodeJS.ProcessEnv = process.env): Promise<import("./types").OutreachReadiness> {
  const sender = detectSenderConfig(env);
  const result: import("./types").OutreachReadiness = { providerUseAllowed: false, enabled: env.NORO_OUTREACH_SEND_ENABLED === "true" && !env.NODE_TEST_CONTEXT && env.NODE_ENV !== "test", from: sender.from, origin: "https://n0ro.com", postalAddress: env.NORO_OUTREACH_POSTAL_ADDRESS?.trim() || null, senderVerified: false, spf: false, dkim: false, dmarc: false, unsubscribeReady: false, suppressionReady: false, durable: Boolean(env.NORO_DATA_ROOT), checkedAt: new Date().toISOString(), blockers: [], replyDomain: env.NORO_OUTREACH_REPLY_DOMAIN?.trim() || null, openTracking: false, clickTracking: false };
  // Resend AUP explicitly prohibits unsolicited cold outreach. A key or domain cannot override this policy.
  result.blockers.push("resend_unsolicited_cold_outreach_prohibited");
  if (COLD_EMAIL_DISPATCH_FROZEN) result.blockers.push(COLD_EMAIL_FROZEN_CODE);
  if (!result.enabled) result.blockers.push("production_sending_disabled");
  if (!sender.configured || sender.provider !== "resend" || !sender.from) result.blockers.push("resend_sender_unconfigured");
  if (!result.postalAddress || result.postalAddress.length < 12) result.blockers.push("postal_address_required");
  // These existing stores require a durable database and a signed unsubscribe secret. Never enable their memory fallback for live dispatch.
  const signing = Boolean(env.NORO_UNSUBSCRIBE_SECRET || env.NORO_AUTH_SECRET || env.SESSION_SECRET || env.SUPABASE_SERVICE_ROLE_KEY);
  result.suppressionReady = Boolean(env.DATABASE_URL) && env.NORO_DATA_STORE !== "memory";
  if (sender.provider === "resend" && env.RESEND_API_KEY && sender.from) {
    try {
      const match = sender.from.match(/(?:<)?([^<>\s]+@([^<>\s]+))(?:>)?$/), domain = match?.[2]?.toLowerCase();
      if (!domain) throw Error("invalid_sender");
      const response = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(10000) });
      const list = await response.json();
      const row = response.ok && Array.isArray(list.data) ? list.data.find((d: { name: string }) => d.name === domain) : null;
      if (row?.id) {
        const detail = await fetch(`https://api.resend.com/domains/${encodeURIComponent(row.id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(10000) });
        const data = await detail.json(); result.senderVerified = detail.ok && data.status === "verified";
        for (const record of Array.isArray(data.records) ? data.records : []) {
          if (record.status !== "verified" || record.type !== "TXT" || typeof record.name !== "string") continue;
          const name = record.name.includes(domain) ? record.name : `${record.name}.${domain}`;
          const txt = (await resolveTxt(name)).map(r=>r.join(""));
          if (record.record === "SPF") result.spf = txt.some(v=>v.startsWith("v=spf1"));
          if (record.record === "DKIM") result.dkim = txt.some(v=>/p=\S+/.test(v));
        }
        result.dmarc = (await resolveTxt(`_dmarc.${domain}`)).some(r=>/^v=DMARC1;?/i.test(r.join("")) && /(?:^|;)\s*p=(none|quarantine|reject)(?:;|$)/.test(r.join("")));
        result.openTracking = data.open_tracking === true; result.clickTracking = data.click_tracking === true;
      }
      const page = await fetch(result.origin + "/unsubscribe", { signal: AbortSignal.timeout(10000) });
      result.unsubscribeReady = signing && result.suppressionReady && page.ok;
    } catch { result.blockers.push("sender_or_dns_verification_failed"); }
  }
  for (const key of ["senderVerified", "spf", "dkim", "dmarc", "unsubscribeReady", "suppressionReady", "durable"] as const) if (!result[key]) result.blockers.push(`${key}_required`);
  return result;
}
