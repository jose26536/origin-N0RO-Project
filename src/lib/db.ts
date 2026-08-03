import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const PLACEHOLDER = "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

/**
 * Normalize DATABASE_URL for Prisma on serverless (Vercel).
 * - Transaction pooler (:6543) needs pgbouncer=true (disables prepared statements)
 * - connection_limit=1 avoids exhausting the pool across warm instances
 */
function normalizeDatabaseUrl(url: string): string {
  let next = url;

  if (/pooler\.supabase\.com:6543|supabase\.co:6543/.test(next)) {
    const u = new URL(next);
    if (!u.searchParams.has("pgbouncer")) {
      u.searchParams.set("pgbouncer", "true");
    }
    if (!u.searchParams.has("connection_limit")) {
      u.searchParams.set("connection_limit", "1");
    }
    next = u.toString();
  }

  if (
    process.env.VERCEL &&
    /db\.[a-z0-9]+\.supabase\.co:5432/i.test(next)
  ) {
    throw new Error(
      "DATABASE_URL points at Supabase direct host :5432, which Vercel cannot reach (IPv6). " +
        "In Supabase → Project Settings → Database → Connect, copy the Transaction pooler URI " +
        "(port 6543 / pooler.supabase.com) into Vercel DATABASE_URL. " +
        "Set DIRECT_URL to the direct URI for migrations only.",
    );
  }

  return next;
}

/**
 * Application persistence via Prisma → production Supabase Postgres.
 * On Vercel, DATABASE_URL must be the Supabase Transaction pooler (port 6543).
 */
function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (url && !url.startsWith("file:")) {
    return normalizeDatabaseUrl(url);
  }

  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  if (isBuild) {
    return PLACEHOLDER;
  }

  if (!url) {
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
