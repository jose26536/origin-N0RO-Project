import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Application persistence via Prisma → production Supabase Postgres.
 * DATABASE_URL must be the Supabase Postgres connection string at runtime.
 */
function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (url && !url.startsWith("file:")) {
    return url;
  }

  // Allow Next.js / Vercel compile without a live DB; queries still need a real URL.
  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  if (isBuild) {
    return "postgresql://postgres:postgres@127.0.0.1:5432/postgres";
  }

  if (!url) {
    throw new Error(
      "Missing DATABASE_URL. Set it to the Supabase Postgres connection string.",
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
