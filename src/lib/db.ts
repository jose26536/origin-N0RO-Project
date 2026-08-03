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

/**
 * Normalize DATABASE_URL for Prisma on serverless (Vercel).
 * Avoid `new URL()` — Postgres passwords often contain characters that break the URL parser.
 */
function normalizeDatabaseUrl(url: string): string {
  let next = url.trim();

  // Strip wrapping quotes sometimes pasted into Vercel env UI
  if (
    (next.startsWith('"') && next.endsWith('"')) ||
    (next.startsWith("'") && next.endsWith("'"))
  ) {
    next = next.slice(1, -1).trim();
  }

  const isPooler =
    /pooler\.supabase\.com:6543/i.test(next) ||
    /supabase\.co:6543/i.test(next) ||
    /:6543(\/|\?|$)/.test(next);

  if (isPooler) {
    next = appendQueryParam(next, "pgbouncer", "true");
    next = appendQueryParam(next, "connection_limit", "1");
  }

  if (
    process.env.VERCEL &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    /db\.[a-z0-9]+\.supabase\.co:5432/i.test(next)
  ) {
    throw new Error(
      "DATABASE_URL points at Supabase direct host :5432, which Vercel cannot reach (IPv6). " +
        "In Supabase → Project Settings → Database → Connect, copy the Transaction pooler URI " +
        "(port 6543 / pooler.supabase.com) into Vercel DATABASE_URL.",
    );
  }

  return next;
}

/**
 * Application persistence via Prisma → production Supabase Postgres.
 * On Vercel, DATABASE_URL must be the Supabase Transaction pooler (port 6543).
 */
function databaseUrl() {
  const raw = process.env.DATABASE_URL?.trim();
  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  // During `next build`, never parse/touch a live DATABASE_URL — page data
  // collection imports this module and must not crash on connection-string quirks.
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
