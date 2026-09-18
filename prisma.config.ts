// Prisma CLI config — used for generate / migrate / db push.
// `prisma generate` must work on Vercel without a live DB (postinstall).
import "dotenv/config";
import { defineConfig } from "prisma/config";
import { normalizePrismaDatabaseUrl } from "./src/lib/noro-data/database-url";

const placeholder =
  "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

/**
 * On Vercel, always use DATABASE_URL (Transaction pooler :6543).
 * DIRECT_URL is typically the IPv6-only direct host and is unreachable from Vercel.
 * Locally, prefer DIRECT_URL for migrations when set, rewritten to the IPv4 pooler
 * when it is the db.<ref>.supabase.co:5432 host.
 */
function resolveUrl() {
  const raw = process.env.VERCEL
    ? process.env.DATABASE_URL?.trim() || placeholder
    : process.env.DIRECT_URL?.trim() ||
      process.env.DATABASE_URL?.trim() ||
      placeholder;
  if (raw === placeholder) return raw;
  try {
    return normalizePrismaDatabaseUrl(raw);
  } catch {
    return raw;
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    url: resolveUrl(),
  },
});
