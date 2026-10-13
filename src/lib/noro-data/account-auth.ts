import { createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

export const MIN_PASSWORD_LENGTH = 8;
export const SESSION_COOKIE = "noro_data_sid";
const TOKEN_PREFIX = "nds1.";

function authSecret() {
  const explicit =
    process.env.NORO_AUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT) {
    return "noro-data-test-session-secret";
  }
  throw new Error("session_secret_missing");
}

function hmac(payload: string) {
  return createHmac("sha256", authSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function validatePassword(password: string) {
  if (typeof password !== "string") return "Password required";
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 128) return "Password is too long.";
  if (!password.trim()) return "Password required";
  return null;
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function passwordsMatch(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function issueDataSession(accountId: string) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const payload = Buffer.from(JSON.stringify({ v: 1, sub: accountId, exp })).toString(
    "base64url",
  );
  return `${TOKEN_PREFIX}${payload}.${hmac(payload)}`;
}

/** Unprivileged destination reference; neither a credential nor a public account ID. */
export function accountControlReference(accountId: string) {
  return `DESTINATION_${createHmac("sha256", authSecret()).update(`publication-destination-v1:${accountId}`).digest("hex").slice(0, 32)}`;
}

export function parseDataSession(token: string | null | undefined): string | null {
  if (!token) return null;
  const value = token.trim();
  if (!value.startsWith(TOKEN_PREFIX)) return null;
  const body = value.slice(TOKEN_PREFIX.length);
  const cut = body.lastIndexOf(".");
  if (cut <= 0) return null;
  const payload = body.slice(0, cut);
  const sig = body.slice(cut + 1);
  try {
    if (!safeEqual(hmac(payload), sig)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: string;
      exp?: number;
    };
    if (!data.sub || typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return data.sub;
  } catch {
    return null;
  }
}

export function sessionCookieSecure() {
  const site = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  ).trim();
  if (site.startsWith("https://")) return true;
  if (process.env.NODE_ENV !== "production") return false;
  return site.length === 0;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: sessionCookieSecure(),
    maxAge: 60 * 60 * 24 * 30,
  };
}
