import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const PLACEHOLDER = "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

function hasQueryParam(url: string, key: string): boolean {
  const q = url.split("?")[1] ?? "";
  return q.split("&").some((part) => part === key || part.startsWith(`${key}=`));
}

function appendQueryParam(url: string, key: string, value: string): string {
  if (hasQueryParam(url, key)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${key}=${value}`;
}

/** Strip quotes Vercel UI sometimes wraps around env values. */
function stripWrappingQuotes(value: string): string {
  const v = value.trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1).trim();
  }
  return v;
}

/**
 * Parse host:port from a postgres URL without `new URL()` (passwords break it).
 * Uses the last `@` so an unescaped `@` in the password still yields a host candidate.
 */
function extractHostPort(url: string): string | null {
  const bare = url.replace(/^postgresql?:\/\//i, "");
  const at = bare.lastIndexOf("@");
  if (at < 0) return null;
  const afterAt = bare.slice(at + 1);
  const hostPort = afterAt.split(/[/?]/)[0] ?? "";
  return hostPort || null;
}

function assertDatabaseUrlSane(url: string): void {
  if (!/^postgresql?:\/\//i.test(url)) {
    throw new Error(
      "DATABASE_URL must start with postgresql:// — paste the full URI from Supabase → Database → Connect.",
    );
  }

  const hostPort = extractHostPort(url);
  if (!hostPort) {
    throw new Error(
      "DATABASE_URL is missing host. Expected …@HOST:PORT/postgres. " +
        "If your password contains @ # ! etc., percent-encode it (e.g. @ → %40, ! → %21).",
    );
  }

  const host = hostPort.split(":")[0] ?? "";
  const looksLikeSupabase =
    /\.supabase\.co$/i.test(host) ||
    /\.pooler\.supabase\.com$/i.test(host) ||
    host === "localhost" ||
    host === "127.0.0.1";

  if (!looksLikeSupabase || /!/.test(host) || !host.includes(".")) {
    throw new Error(
      `DATABASE_URL host looks invalid ("${hostPort}"). ` +
        "This usually means the database password has special characters (@, !, #, %) that were not percent-encoded, " +
        "so Prisma parsed part of the password as the hostname. " +
        "Fix: Supabase → Database → Connect → copy Transaction pooler URI, or encode the password with encodeURIComponent. " +
        "Example: password 2026!Supabase → 2026%21Supabase",
    );
  }

  if (
    process.env.VERCEL &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    /^db\.[a-z0-9]+\.supabase\.co:5432$/i.test(hostPort)
  ) {
    throw new Error(
      "DATABASE_URL uses Supabase direct host :5432 (unreachable from Vercel / IPv6). " +
        "Use the Transaction pooler URI (*.pooler.supabase.com:6543) instead.",
    );
  }
}

/**
 * Normalize DATABASE_URL for Prisma on serverless (Vercel).
 * Avoid `new URL()` — Postgres passwords often break the URL parser.
 */
function normalizeDatabaseUrl(url: string): string {
  let next = stripWrappingQuotes(url);
  assertDatabaseUrlSane(next);

  const isPooler =
    /pooler\.supabase\.com:6543/i.test(next) ||
    /supabase\.co:6543/i.test(next) ||
    /:6543(\/|\?|$)/.test(next);

  if (isPooler) {
    next = appendQueryParam(next, "pgbouncer", "true");
    next = appendQueryParam(next, "connection_limit", "1");
  }

  return next;
}

function databaseUrl() {
  const raw = process.env.DATABASE_URL?.trim();
  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  if (isBuild) {
    return PLACEHOLDER;
  }

  if (raw && !raw.startsWith("file:")) {
    return normalizeDatabaseUrl(raw);
  }

  if (!raw) {
    throw new Error(
      "Missing DATABASE_URL. On Vercel use the Supabase Transaction pooler URI (port 6543).",
    );
  }
  throw new Error(
    "Local SQLite persistence is disabled. Use the Supabase Postgres DATABASE_URL.",
  );
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl(),
      },
    },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
