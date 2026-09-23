/**
 * Production unsubscribe + tenant-scoped email suppression.
 * Opaque HMAC tokens (id.sig). Email never appears in the public URL.
 * Durable via Prisma when DATABASE_URL is set; memory fallback for unit tests.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { shouldUsePrismaStore } from "../store";

export type SuppressionRow = {
  id: string;
  accountId: string;
  email: string;
  contactRef: string;
  reason: string;
  source: string;
  campaignId: string | null;
  suppressedAt: string;
};

export type UnsubscribeTokenRow = {
  id: string;
  accountId: string;
  email: string;
  contactRef: string;
  campaignId: string | null;
  expiresAt: string;
  usedAt: string | null;
};

export type UnsubscribeFailCode =
  | "TOKEN_MISSING"
  | "TOKEN_INVALID"
  | "TOKEN_TAMPERED"
  | "TOKEN_EXPIRED"
  | "TOKEN_UNKNOWN"
  | "PLAIN_EMAIL_DENIED"
  | "SECRET_MISSING";

export type ApplyUnsubscribeResult =
  | { ok: true; already: boolean; accountId: string; suppression: SuppressionRow }
  | { ok: false; code: UnsubscribeFailCode };

type MemState = {
  tokens: Map<string, UnsubscribeTokenRow>;
  suppression: Map<string, SuppressionRow>;
};

const g = globalThis as unknown as { __noroDataUnsub?: MemState };

function mem(): MemState {
  if (!g.__noroDataUnsub) {
    g.__noroDataUnsub = { tokens: new Map(), suppression: new Map() };
  }
  return g.__noroDataUnsub;
}

export function resetUnsubscribeState() {
  g.__noroDataUnsub = { tokens: new Map(), suppression: new Map() };
}

function suppressionKey(accountId: string, email: string) {
  return `${accountId}::${email.trim().toLowerCase()}`;
}

export function hashContactRef(accountId: string, email: string): string {
  return createHash("sha256").update(`${accountId}|${email.trim().toLowerCase()}`).digest("hex");
}

function newId(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function secret(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.NORO_UNSUBSCRIBE_SECRET?.trim() ||
    env.NORO_AUTH_SECRET?.trim() ||
    env.SESSION_SECRET?.trim() ||
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    (env.NODE_ENV === "test" || env.NODE_TEST_CONTEXT ? "noro-unsubscribe-test-secret" : "")
  );
}

function signId(id: string, env?: NodeJS.ProcessEnv): string {
  const s = secret(env);
  if (!s) throw new Error("unsubscribe_secret_missing");
  return createHmac("sha256", s).update(`unsub:v1:${id}`).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function prismaEnabled(): boolean {
  return shouldUsePrismaStore();
}

async function prismaClient() {
  const { prisma } = await import("@/lib/db");
  return prisma;
}

export async function createUnsubscribeToken(
  input: {
    accountId: string;
    email: string;
    campaignId?: string | null;
    ttlMs?: number;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ token: string; row: UnsubscribeTokenRow; path: string }> {
  const email = input.email.trim().toLowerCase();
  if (!input.accountId || !email || !email.includes("@")) {
    throw new Error("unsubscribe_token_input_invalid");
  }
  const ttl = input.ttlMs ?? 365 * 24 * 60 * 60 * 1000;
  const row: UnsubscribeTokenRow = {
    id: newId("unsub"),
    accountId: input.accountId,
    email,
    contactRef: hashContactRef(input.accountId, email),
    campaignId: input.campaignId ?? null,
    expiresAt: new Date(Date.now() + ttl).toISOString(),
    usedAt: null,
  };
  if (prismaEnabled()) {
    const prisma = await prismaClient();
    await prisma.noroDataUnsubscribeToken.create({
      data: {
        id: row.id,
        accountId: row.accountId,
        email: row.email,
        contactRef: row.contactRef,
        campaignId: row.campaignId,
        expiresAt: new Date(row.expiresAt),
        usedAt: null,
      },
    });
  } else {
    mem().tokens.set(row.id, row);
  }
  const token = `${row.id}.${signId(row.id, env)}`;
  return { token, row, path: `/unsubscribe?t=${encodeURIComponent(token)}` };
}

export function buildUnsubscribeUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/unsubscribe?t=${encodeURIComponent(token)}`;
}

export async function getSuppression(accountId: string, email: string): Promise<SuppressionRow | null> {
  const normalized = email.trim().toLowerCase();
  if (prismaEnabled()) {
    const prisma = await prismaClient();
    const row = await prisma.noroDataSuppression.findUnique({
      where: { accountId_email: { accountId, email: normalized } },
    });
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.accountId,
      email: row.email,
      contactRef: row.contactRef,
      reason: row.reason,
      source: row.source,
      campaignId: row.campaignId,
      suppressedAt: row.suppressedAt.toISOString(),
    };
  }
  return mem().suppression.get(suppressionKey(accountId, normalized)) ?? null;
}

export async function isEmailSuppressed(accountId: string, email: string): Promise<boolean> {
  if (!accountId || !email) return false;
  return Boolean(await getSuppression(accountId, email));
}

/** Pre-send policy gate: reject suppressed recipients before any send. */
export async function assertNotSuppressedForSend(
  accountId: string,
  email: string,
): Promise<{ ok: true } | { ok: false; code: "CONTACT_SUPPRESSED" }> {
  if (await isEmailSuppressed(accountId, email)) {
    return { ok: false, code: "CONTACT_SUPPRESSED" };
  }
  return { ok: true };
}

export async function suppressEmail(
  email: string,
  opts: {
    accountId: string;
    reason?: string;
    source?: string;
    campaignId?: string | null;
  },
): Promise<SuppressionRow> {
  const normalized = email.trim().toLowerCase();
  const existing = await getSuppression(opts.accountId, normalized);
  if (existing) return existing;
  const row: SuppressionRow = {
    id: newId("sup"),
    accountId: opts.accountId,
    email: normalized,
    contactRef: hashContactRef(opts.accountId, normalized),
    reason: opts.reason ?? "unsubscribed",
    source: opts.source ?? "unsubscribe",
    campaignId: opts.campaignId ?? null,
    suppressedAt: new Date().toISOString(),
  };
  if (prismaEnabled()) {
    const prisma = await prismaClient();
    try {
      await prisma.noroDataSuppression.create({
        data: {
          id: row.id,
          accountId: row.accountId,
          email: row.email,
          contactRef: row.contactRef,
          reason: row.reason,
          source: row.source,
          campaignId: row.campaignId,
          suppressedAt: new Date(row.suppressedAt),
        },
      });
    } catch {
      const again = await getSuppression(opts.accountId, normalized);
      if (again) return again;
      throw new Error("suppression_persist_failed");
    }
  } else {
    mem().suppression.set(suppressionKey(opts.accountId, normalized), row);
  }
  return row;
}

async function loadToken(id: string): Promise<UnsubscribeTokenRow | null> {
  if (prismaEnabled()) {
    const prisma = await prismaClient();
    const row = await prisma.noroDataUnsubscribeToken.findUnique({ where: { id } });
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.accountId,
      email: row.email,
      contactRef: row.contactRef,
      campaignId: row.campaignId,
      expiresAt: row.expiresAt.toISOString(),
      usedAt: row.usedAt ? row.usedAt.toISOString() : null,
    };
  }
  return mem().tokens.get(id) ?? null;
}

async function markTokenUsed(id: string, usedAt: string) {
  if (prismaEnabled()) {
    const prisma = await prismaClient();
    await prisma.noroDataUnsubscribeToken.update({
      where: { id },
      data: { usedAt: new Date(usedAt) },
    });
  } else {
    const row = mem().tokens.get(id);
    if (row && !row.usedAt) row.usedAt = usedAt;
  }
}

export async function applyUnsubscribeToken(
  tokenRaw: string | null | undefined,
  opts: { plainEmailQuery?: string | null; nowMs?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<ApplyUnsubscribeResult> {
  if (opts.plainEmailQuery && String(opts.plainEmailQuery).trim()) {
    return { ok: false, code: "PLAIN_EMAIL_DENIED" };
  }
  const token = (tokenRaw ?? "").trim();
  if (!token) return { ok: false, code: "TOKEN_MISSING" };
  const env = opts.env ?? process.env;
  if (!secret(env)) return { ok: false, code: "SECRET_MISSING" };

  const cut = token.lastIndexOf(".");
  if (cut <= 0) return { ok: false, code: "TOKEN_INVALID" };
  const id = token.slice(0, cut);
  const sig = token.slice(cut + 1);
  if (!id.startsWith("unsub_")) return { ok: false, code: "TOKEN_INVALID" };
  let expected: string;
  try {
    expected = signId(id, env);
  } catch {
    return { ok: false, code: "SECRET_MISSING" };
  }
  if (!safeEqual(sig, expected)) return { ok: false, code: "TOKEN_TAMPERED" };

  const row = await loadToken(id);
  if (!row) return { ok: false, code: "TOKEN_UNKNOWN" };
  const now = opts.nowMs ?? Date.now();
  if (Date.parse(row.expiresAt) <= now) return { ok: false, code: "TOKEN_EXPIRED" };

  const prior = await getSuppression(row.accountId, row.email);
  const suppression = await suppressEmail(row.email, {
    accountId: row.accountId,
    reason: "unsubscribed",
    source: "unsubscribe_link",
    campaignId: row.campaignId,
  });
  const already = Boolean(prior) || Boolean(row.usedAt);
  if (!row.usedAt) await markTokenUsed(row.id, new Date(now).toISOString());

  return { ok: true, already, accountId: row.accountId, suppression };
}

export function assertTokenAccountBoundSync(
  token: string,
  accountId: string,
  rowAccountId: string,
  env?: NodeJS.ProcessEnv,
): boolean {
  const cut = token.lastIndexOf(".");
  if (cut <= 0) return false;
  const id = token.slice(0, cut);
  const sig = token.slice(cut + 1);
  try {
    if (!safeEqual(sig, signId(id, env))) return false;
  } catch {
    return false;
  }
  return rowAccountId === accountId;
}

const PLAIN_EMAIL_QUERY_KEYS = ["email", "e", "recipient", "address", "mail", "to"] as const;

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function plainEmailFromQuery(query: Record<string, string | string[] | undefined>): string | null {
  for (const key of PLAIN_EMAIL_QUERY_KEYS) {
    const raw = firstQueryValue(query[key]);
    if (raw && raw.trim()) return raw.trim();
  }
  return null;
}

export type UnsubscribePageState =
  | { status: "ok"; already: boolean }
  | { status: "idle" }
  | { status: "error"; code: UnsubscribeFailCode };

export async function resolveUnsubscribeRequest(
  query: Record<string, string | string[] | undefined>,
  opts: { nowMs?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<UnsubscribePageState> {
  const token = firstQueryValue(query.t) ?? firstQueryValue(query.token);
  const plain = plainEmailFromQuery(query);
  if (!token && !plain) return { status: "idle" };
  const result = await applyUnsubscribeToken(token, {
    plainEmailQuery: plain,
    nowMs: opts.nowMs,
    env: opts.env,
  });
  if (!result.ok) return { status: "error", code: result.code };
  return { status: "ok", already: result.already };
}
