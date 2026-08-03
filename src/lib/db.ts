import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Application persistence via Prisma → production Supabase Postgres.
 * DATABASE_URL must be the Supabase Postgres connection string (no local SQLite).
 */
function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Missing DATABASE_URL. Set it to the Supabase Postgres connection string.",
    );
  }
  if (url.startsWith("file:")) {
    throw new Error(
      "Local SQLite persistence is disabled. Use the Supabase Postgres DATABASE_URL.",
    );
  }
  return url;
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
