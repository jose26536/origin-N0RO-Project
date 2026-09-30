import { randomUUID } from "node:crypto";
import { promises as fs, createReadStream } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";

export const BEHAVIOR_EVENTS = ["page_view", "cta_click", "product_open", "verify_run", "api_open", "intelligence_run", "leads_run", "pricing_view", "trial_click", "checkout_start", "checkout_complete", "sign_in_attempt", "google_sign_in_attempt", "activation", "cold_email_attempt", "feedback_submit"] as const;
export type BehaviorName = typeof BEHAVIOR_EVENTS[number];
export type BehaviorEvent = { timestamp: string; visitorId: string | null; sessionId: string | null; accountId: string | null; event: BehaviorName; path: string; product: string | null; utm_source?: string; utm_medium?: string; utm_campaign?: string; metadata: { action?: string; referrerHost?: string } };
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function anonymousId(value?: string) { return value && UUID.test(value) ? value : randomUUID(); }
export function safePath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x20]/.test(value)) return "/";
  return value.split(/[?#]/)[0].slice(0, 200);
}
export function behaviorProduct(value: unknown): string | null { return typeof value === "string" && ["verify", "api", "intelligence", "leads"].includes(value) ? value : null; }
export function productForPath(p: string) { return p.startsWith("/verify") ? "verify" : p === "/api" || /^\/data\/(api|playground)(?:\/|$)/.test(p) ? "api" : p.startsWith("/data/intelligence") ? "intelligence" : p.startsWith("/data/leads") ? "leads" : null; }
export function attribution(input: Record<string, unknown>) {
  const out: Pick<BehaviorEvent, "utm_source" | "utm_medium" | "utm_campaign"> = {};
  for (const key of ["utm_source", "utm_medium", "utm_campaign"] as const) {
    const value = input[key];
    if (typeof value === "string" && /^[a-zA-Z0-9_.~ -]{1,80}$/.test(value)) out[key] = value;
  }
  return out;
}
export function sourceAttribution(input: Record<string, unknown>) {
  const host = input.referrerHost;
  return { ...attribution(input), ...(typeof host === "string" && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) && host.length <= 253 && !["n0ro.com", "www.n0ro.com", "localhost"].includes(host) ? { referrerHost: host } : {}) };
}
export function makeBehaviorEvent(input: Record<string, unknown>, identity: { visitorId: string | null; sessionId: string | null; accountId: string | null }, now = new Date()): BehaviorEvent | null {
  if (!BEHAVIOR_EVENTS.includes(input.event as BehaviorName)) return null;
  const page = safePath(input.path);
  const action = input.metadata && typeof input.metadata === "object" ? (input.metadata as Record<string, unknown>).action : null;
  return { timestamp: now.toISOString(), ...identity, event: input.event as BehaviorName, path: page, product: behaviorProduct(input.product) || productForPath(page), ...attribution(input), metadata: { ...("referrerHost" in sourceAttribution(input) ? { referrerHost: sourceAttribution(input).referrerHost } : {}), ...(typeof action === "string" && ["signin", "signup", "google", "ask", "intel", "playground", "gtm_send", "gtm_schedule", "verify", "feedback", "trial", "navigation", "pricing"].includes(action) ? { action } : {}) } };
}
function root() { return path.join(process.env.NORO_DATA_ROOT || path.join(process.cwd(), ".noro-data"), "behavior"); }
let queue: Promise<unknown> = Promise.resolve();
export async function appendBehavior(events: BehaviorEvent[]) {
  const write = async () => {
    await fs.mkdir(root(), { recursive: true });
    for (const event of events) {
      // First successful product action per session. No account/email/form payload is inspected.
      if (event.event === "activation") {
        const existing = await readBehavior(new Date(Date.parse(event.timestamp) - 86400000), new Date(Date.parse(event.timestamp) + 1));
        if (existing.some(e => e.event === "activation" && e.sessionId === event.sessionId)) continue;
      }
      if (event.event === "checkout_complete") {
        let seen = false;
        for (const filename of (await fs.readdir(root())).filter(f => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))) {
          for await (const line of createInterface({ input: createReadStream(path.join(root(), filename)), crlfDelay: Infinity })) {
            try { const row = JSON.parse(line) as BehaviorEvent; if (row.event === "checkout_complete" && row.accountId === event.accountId && row.product === event.product) { seen = true; break; } } catch { /* partial line */ }
          }
          if (seen) break;
        }
        if (seen) continue;
      }
      await fs.appendFile(path.join(root(), `${event.timestamp.slice(0,10)}.jsonl`), JSON.stringify(event) + "\n", "utf8");
    }
  };
  const next = queue.then(write, write); queue = next.catch(() => undefined); await next;
}
export async function readBehavior(start: Date, end: Date): Promise<BehaviorEvent[]> {
  const rows: BehaviorEvent[] = [];
  const days = new Set([start.toISOString().slice(0,10), end.toISOString().slice(0,10)]);
  for (const day of days) {
    const file = path.join(root(), `${day}.jsonl`);
    try { await fs.access(file); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") continue; throw e; }
    for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
      try {
        const row = JSON.parse(line) as BehaviorEvent;
        const time = Date.parse(row.timestamp);
        if (time >= +start && time < +end && BEHAVIOR_EVENTS.includes(row.event) && (row.visitorId === null || UUID.test(row.visitorId)) && (row.sessionId === null || UUID.test(row.sessionId))) rows.push(row);
      } catch { /* Ignore a partial final line during concurrent append. */ }
    }
  }
  return rows.sort((a,b) => a.timestamp.localeCompare(b.timestamp));
}
export function behaviorReport(rows: BehaviorEvent[], start: Date, end: Date) {
  const events = rows.filter(e => Date.parse(e.timestamp) >= +start && Date.parse(e.timestamp) < +end).sort((a,b) => a.timestamp.localeCompare(b.timestamp));
  const names = { PAGE_VIEWS: "page_view", CTA_CLICKS: "cta_click", PRODUCT_OPENS: "product_open", VERIFY_RUNS: "verify_run", API_OPENS: "api_open", INTELLIGENCE_RUNS: "intelligence_run", LEADS_RUNS: "leads_run", PRICING_VIEWS: "pricing_view", TRIAL_CLICKS: "trial_click", CHECKOUT_STARTS: "checkout_start", CHECKOUT_COMPLETES: "checkout_complete", SIGN_IN_ATTEMPTS: "sign_in_attempt", GOOGLE_SIGN_IN_ATTEMPTS: "google_sign_in_attempt", ACTIVATIONS: "activation", COLD_EMAIL_ATTEMPTS: "cold_email_attempt", FEEDBACK_SUBMITS: "feedback_submit" };
  const pages: Record<string,number> = {};
  for (const e of events) if (e.event === "page_view") pages[e.path] = (pages[e.path] || 0) + 1;
  const sessions = [...new Set(events.map(e => e.sessionId).filter((id): id is string => id !== null))].map(id => {
    const journey = events.filter(e => e.sessionId === id), landing = journey.find(e => e.event === "page_view"), source = journey.find(e => e.utm_source || e.metadata.referrerHost);
    return { SESSION_ID: id, SOURCE: source ? sourceAttribution({ ...source, referrerHost: source.metadata.referrerHost }) : null, LANDING_PAGE: landing?.path ?? null, LANDING_PAGE_IS_FIRST_OBSERVED_IN_WINDOW: true, EVENT_SEQUENCE: journey.map(e => ({ timestamp: e.timestamp, event: e.event, path: e.path, product: e.product })), LAST_EVENT: journey.at(-1) ? { timestamp: journey.at(-1)!.timestamp, event: journey.at(-1)!.event, path: journey.at(-1)!.path } : null };
  });
  return { ok: true, WINDOW_UTC: { start: start.toISOString(), end: end.toISOString() }, VISITORS: new Set(events.map(e => e.visitorId).filter(Boolean)).size, ...Object.fromEntries(Object.entries(names).map(([key,name]) => [key, events.filter(e => e.event === name).length])), TOP_PAGES: Object.entries(pages).sort((a,b) => b[1]-a[1]).map(([path,views]) => ({ path, views })), SESSIONS: sessions, definitions: { visitors: "Distinct anonymous cookie IDs, not proven individual people; blockers/cookie clearing may split visitors.", activation: "First successful product action per session.", runs: "Successful server responses; failed attempts do not count as completed product runs.", checkout_complete: "First Stripe-verified checkout completion observed per account/product; later confirmations cannot create another conversion.", last_event: "Last recorded event; browser exits are not inferred.", coverage: "Forward-only. Client events require JavaScript; known operator/test traffic excluded where identifiable. No fingerprinting or invented bot detection." } };
}
