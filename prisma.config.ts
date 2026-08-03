// Prisma CLI config — used for generate / migrate / db push.
// `prisma generate` must work on Vercel without a live DB (postinstall).
import "dotenv/config";
import { defineConfig } from "prisma/config";

const placeholder =
  "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

// Prefer DIRECT_URL for CLI migrate/push when set; else DATABASE_URL; else placeholder.
const databaseUrl =
  process.env.DIRECT_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  placeholder;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    // For `db push` / migrate, DIRECT_URL (direct :5432) is preferred when present.
    // Runtime app uses process.env.DATABASE_URL via PrismaClient (pooler on Vercel).
    url: databaseUrl,
  },
});
