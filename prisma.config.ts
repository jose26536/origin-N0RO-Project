// Prisma CLI config — used for generate / migrate / db push.
// `prisma generate` must work on Vercel without a live DB (postinstall).
import "dotenv/config";
import { defineConfig } from "prisma/config";

const placeholder =
  "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

/**
 * On Vercel, always use DATABASE_URL (Transaction pooler :6543).
 * DIRECT_URL is typically the IPv6-only direct host and is unreachable from Vercel.
 * Locally, prefer DIRECT_URL for migrations when set.
 */
const databaseUrl = process.env.VERCEL
  ? process.env.DATABASE_URL?.trim() || placeholder
  : process.env.DIRECT_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    placeholder;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    url: databaseUrl,
  },
});
