import { PrismaClient } from "@prisma/client";
import { normalizePrismaDatabaseUrl } from "@/lib/noro-data/database-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const PLACEHOLDER = "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

function databaseUrl() {
  const raw = process.env.DATABASE_URL?.trim();
  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  if (isBuild) {
    return PLACEHOLDER;
  }

  if (raw && !raw.startsWith("file:")) {
    return normalizePrismaDatabaseUrl(raw);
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
