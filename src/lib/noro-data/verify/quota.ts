import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { VERIFY_FREE_LIMIT, type VerifyQuotaState } from "./types";

const COOKIE = "noro_verify_q";

function secret(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.NORO_VERIFY_QUOTA_SECRET?.trim() ||
    env.SESSION_SECRET?.trim() ||
    "noro-verify-dev-quota-not-for-production"
  );
}

function sign(payload: string, env?: NodeJS.ProcessEnv): string {
  return createHmac("sha256", secret(env)).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export type QuotaCookie = {
  visitorId: string;
  used: number;
};

export function parseQuotaCookie(
  raw: string | undefined | null,
  env?: NodeJS.ProcessEnv,
): QuotaCookie | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [visitorId, usedRaw, sig] = parts;
  if (!visitorId || !usedRaw || !sig) return null;
  const payload = `${visitorId}.${usedRaw}`;
  if (!safeEqual(sign(payload, env), sig)) return null;
  const used = Number(usedRaw);
  if (!Number.isFinite(used) || used < 0 || used > 10_000) return null;
  return { visitorId, used: Math.floor(used) };
}

export function mintQuotaCookie(state: QuotaCookie, env?: NodeJS.ProcessEnv): string {
  const payload = `${state.visitorId}.${state.used}`;
  return `${payload}.${sign(payload, env)}`;
}

export function newVisitorId(): string {
  return randomBytes(16).toString("hex");
}

export function quotaStateFromCookie(
  raw: string | undefined | null,
  env?: NodeJS.ProcessEnv,
): VerifyQuotaState {
  const parsed = parseQuotaCookie(raw, env);
  if (!parsed) {
    return {
      visitorId: newVisitorId(),
      used: 0,
      remaining: VERIFY_FREE_LIMIT,
      limit: VERIFY_FREE_LIMIT,
      paywall: false,
    };
  }
  const remaining = Math.max(0, VERIFY_FREE_LIMIT - parsed.used);
  return {
    visitorId: parsed.visitorId,
    used: parsed.used,
    remaining,
    limit: VERIFY_FREE_LIMIT,
    paywall: remaining <= 0,
  };
}

export function consumeQuota(state: VerifyQuotaState): VerifyQuotaState {
  if (state.paywall) return state;
  const used = state.used + 1;
  const remaining = Math.max(0, VERIFY_FREE_LIMIT - used);
  return {
    ...state,
    used,
    remaining,
    paywall: remaining <= 0,
  };
}

export function quotaCookieHeader(state: VerifyQuotaState, env?: NodeJS.ProcessEnv): string {
  const value = mintQuotaCookie({ visitorId: state.visitorId, used: state.used }, env);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}

export function quotaCookieName() {
  return COOKIE;
}
