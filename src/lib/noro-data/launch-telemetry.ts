import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

export type LaunchVisit = {
  id: string;
  path: string;
  product: string | null;
  at: string;
  ref?: string;
  internal?: boolean;
};

export type LaunchFeedback = {
  id: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  product: string;
  accountRef: string | null;
  at: string;
};

export type LaunchEvent = {
  id: string;
  kind:
    | "sign_in"
    | "product_open"
    | "first_action"
    | "trial_checkout_start"
    | "trial_started"
    | "returning"
    | "paid";
  product?: string;
  accountRef?: string | null;
  at: string;
  internal?: boolean;
};

type LaunchStore = {
  visits: LaunchVisit[];
  feedback: LaunchFeedback[];
  events: LaunchEvent[];
};

const EMPTY: LaunchStore = { visits: [], feedback: [], events: [] };

function dataRoot() {
  return (process.env.NORO_DATA_ROOT || path.join(process.cwd(), ".noro-data")).trim();
}

function filePath() {
  return path.join(dataRoot(), "launch-telemetry.json");
}

function isInternal(ref?: string | null, email?: string | null) {
  const hay = `${ref ?? ""} ${email ?? ""}`.toLowerCase();
  return (
    hay.includes("localhost") ||
    hay.includes("127.0.0.1") ||
    hay.includes("@noro.internal") ||
    hay.includes("cursor-test") ||
    hay.includes("operator@")
  );
}

async function readStore(): Promise<LaunchStore> {
  try {
    const raw = await fs.readFile(filePath(), "utf8");
    const parsed = JSON.parse(raw) as LaunchStore;
    return {
      visits: Array.isArray(parsed.visits) ? parsed.visits : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return { ...EMPTY, visits: [], feedback: [], events: [] };
  }
}

async function writeStore(store: LaunchStore) {
  await fs.mkdir(dataRoot(), { recursive: true });
  await fs.writeFile(filePath(), JSON.stringify(store), "utf8");
}

function nid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function productFromPath(p: string): string | null {
  if (p.startsWith("/verify")) return "verify";
  if (p.startsWith("/data/leads")) return "leads";
  if (p.startsWith("/data/intelligence")) return "intelligence";
  if (p.startsWith("/data/api") || p.startsWith("/data/playground")) return "api";
  if (p.startsWith("/data/docs")) return "docs";
  if (p.startsWith("/data")) return "workspace";
  if (p === "/" || p.startsWith("/#")) return "home";
  return null;
}

export async function recordVisit(input: { path: string; ref?: string }) {
  const store = await readStore();
  const visit: LaunchVisit = {
    id: nid("v"),
    path: input.path.slice(0, 200),
    product: productFromPath(input.path),
    at: new Date().toISOString(),
    ref: input.ref?.slice(0, 200),
    internal: isInternal(input.ref),
  };
  store.visits.push(visit);
  if (store.visits.length > 50_000) store.visits = store.visits.slice(-40_000);
  await writeStore(store);
  return visit;
}

export async function recordFeedback(input: {
  rating: number;
  comment?: string;
  product: string;
  accountRef?: string | null;
}) {
  const rating = Math.max(1, Math.min(5, Math.round(input.rating))) as 1 | 2 | 3 | 4 | 5;
  const store = await readStore();
  const row: LaunchFeedback = {
    id: nid("fb"),
    rating,
    comment: (input.comment ?? "").slice(0, 2000),
    product: input.product.slice(0, 40),
    accountRef: input.accountRef ? input.accountRef.slice(0, 120) : null,
    at: new Date().toISOString(),
  };
  store.feedback.push(row);
  await writeStore(store);
  return row;
}

export async function recordLaunchEvent(input: {
  kind: LaunchEvent["kind"];
  product?: string;
  accountRef?: string | null;
}) {
  const store = await readStore();
  const row: LaunchEvent = {
    id: nid("e"),
    kind: input.kind,
    product: input.product,
    accountRef: input.accountRef ?? null,
    at: new Date().toISOString(),
    internal: isInternal(null, input.accountRef),
  };
  store.events.push(row);
  if (store.events.length > 50_000) store.events = store.events.slice(-40_000);
  await writeStore(store);
  return row;
}

function inWindow(iso: string, sinceMs: number | null) {
  if (sinceMs == null) return true;
  return Date.parse(iso) >= sinceMs;
}

function windowStart(label: "24h" | "7d" | "all"): number | null {
  if (label === "all") return null;
  const now = Date.now();
  return label === "24h" ? now - 86_400_000 : now - 7 * 86_400_000;
}

function summarizeWindow(store: LaunchStore, label: "24h" | "7d" | "all") {
  const since = windowStart(label);
  const visits = store.visits.filter((v) => !v.internal && inWindow(v.at, since));
  const events = store.events.filter((e) => !e.internal && inWindow(e.at, since));
  const feedback = store.feedback.filter((f) => inWindow(f.at, since));
  const uniqueVisitors = new Set(visits.map((v) => `${v.ref ?? ""}|${v.path.split("?")[0]}|${v.at.slice(0, 13)}`));
  // Prefer distinct visit ids as visitor proxy when no durable anon id — count visits as page sessions.
  const realVisitors = visits.length;
  const signedIn = events.filter((e) => e.kind === "sign_in").length;
  const activated = events.filter((e) => e.kind === "first_action").length;
  const returning = events.filter((e) => e.kind === "returning").length;
  const byProduct = {
    verify: events.filter((e) => e.product === "verify" && (e.kind === "product_open" || e.kind === "first_action")).length,
    api: events.filter((e) => e.product === "api" && (e.kind === "product_open" || e.kind === "first_action")).length,
    intelligence: events.filter((e) => e.product === "intelligence" && (e.kind === "product_open" || e.kind === "first_action")).length,
    leads: events.filter((e) => e.product === "leads" && (e.kind === "product_open" || e.kind === "first_action")).length,
  };
  const trialCheckoutStarts = events.filter((e) => e.kind === "trial_checkout_start").length;
  const trialsStarted = events.filter((e) => e.kind === "trial_started").length;
  const paid = events.filter((e) => e.kind === "paid").length;
  const stars = [1, 2, 3, 4, 5].map((n) => feedback.filter((f) => f.rating === n).length);
  const avg =
    feedback.length === 0
      ? null
      : feedback.reduce((s, f) => s + f.rating, 0) / feedback.length;
  return {
    window: label,
    REAL_VISITORS: realVisitors,
    UNIQUE_SESSION_PROXY: uniqueVisitors.size,
    SIGNED_IN_USERS: signedIn,
    ACTIVATED_USERS: activated,
    RETURNING_USERS: returning,
    VERIFY_USERS: byProduct.verify,
    API_USERS: byProduct.api,
    INTELLIGENCE_USERS: byProduct.intelligence,
    LEADS_USERS: byProduct.leads,
    TRIAL_CHECKOUT_STARTS: trialCheckoutStarts,
    TRIALS_STARTED: trialsStarted,
    PAID_USERS: paid,
    MRR: null as number | null, // only real Stripe-derived MRR; not invented here
    FEEDBACK_RESPONSES: feedback.length,
    AVERAGE_RATING: avg,
    "1_STAR": stars[0],
    "2_STAR": stars[1],
    "3_STAR": stars[2],
    "4_STAR": stars[3],
    "5_STAR": stars[4],
  };
}

export async function launchDashboard() {
  const store = await readStore();
  return {
    ok: true as const,
    note: "Internal/test traffic excluded when marked. MRR is null unless derived from real Stripe payments elsewhere.",
    last24h: summarizeWindow(store, "24h"),
    last7d: summarizeWindow(store, "7d"),
    allTime: summarizeWindow(store, "all"),
  };
}
