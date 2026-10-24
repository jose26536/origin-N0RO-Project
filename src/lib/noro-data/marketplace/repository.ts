import type { PrismaClient } from "@prisma/client";
import {
  createMemoryMarketplaceRepository,
  getMemoryMarketplaceRepository,
  resetMemoryMarketplaceRepository,
} from "./memory-repository";
import { createPrismaMarketplaceRepository } from "./prisma-repository";
import type { MarketplaceRepository } from "./types";

const globalMarketplace = globalThis as unknown as {
  __noroMarketplaceRepo?: MarketplaceRepository;
  __noroMarketplaceMode?: "memory" | "prisma";
};

/** True on Fly / production Node — durable marketplace store is mandatory here. */
export function isMarketplaceProductionRuntime(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.NODE_ENV === "production" || Boolean(env.FLY_APP_NAME?.trim());
}

/**
 * Whether memory store is explicitly allowed.
 * Production requires NORO_MARKETPLACE_ALLOW_MEMORY=1 (emergency only).
 * Non-production allows memory for unit tests and local UI without Postgres.
 */
export function isMarketplaceMemoryAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NORO_MARKETPLACE_ALLOW_MEMORY === "1") return true;
  return !isMarketplaceProductionRuntime(env);
}

/**
 * Marketplace persistence selection (pure; no side effects).
 * - NORO_MARKETPLACE_STORE=memory|prisma forces a mode when allowed
 * - otherwise follows shouldUsePrismaStore() (DATABASE_URL + test conventions)
 *
 * Production never silently uses memory: getMarketplaceRepository() throws instead.
 */
export function shouldUsePrismaMarketplace(env: NodeJS.ProcessEnv = process.env): boolean {
  const forced = env.NORO_MARKETPLACE_STORE?.trim().toLowerCase();
  if (forced === "memory") return false;
  if (forced === "prisma") return true;
  // Mirror store.ts conventions without mutating process.env.
  if (env.NORO_DATA_STORE === "memory") return false;
  if (env.NODE_TEST_CONTEXT && env.NORO_DATA_PERSIST_TEST !== "1") return false;
  const url = env.DATABASE_URL?.trim() ?? "";
  return Boolean(url) && !url.startsWith("file:");
}

/**
 * Fail closed when durable storage is required but unavailable.
 * Never includes connection strings or secrets in the error message.
 */
export function assertMarketplaceDurableConfig(env: NodeJS.ProcessEnv = process.env): void {
  const wantsPrisma = shouldUsePrismaMarketplace(env);
  const prod = isMarketplaceProductionRuntime(env);
  const memoryOk = isMarketplaceMemoryAllowed(env);

  if (prod && env.NORO_MARKETPLACE_STORE?.trim().toLowerCase() === "memory" && !memoryOk) {
    throw Object.assign(new Error("marketplace_memory_forbidden"), {
      code: "marketplace_memory_forbidden",
      message:
        "NORO_MARKETPLACE_STORE=memory is not allowed in production. Use Prisma (DATABASE_URL) or set NORO_MARKETPLACE_ALLOW_MEMORY=1 only for emergency break-glass.",
    });
  }

  if (!wantsPrisma) {
    if (!memoryOk) {
      throw Object.assign(new Error("marketplace_requires_durable_store"), {
        code: "marketplace_requires_durable_store",
        message:
          "Marketplace requires a durable Prisma store in production. Configure DATABASE_URL (Postgres) and ensure marketplace migrations are applied. Memory fallback is disabled.",
      });
    }
    return;
  }

  const url = env.DATABASE_URL?.trim() ?? "";
  if (!url || url.startsWith("file:")) {
    throw Object.assign(new Error("marketplace_database_unconfigured"), {
      code: "marketplace_database_unconfigured",
      message:
        "Marketplace durable mode requires DATABASE_URL pointing at Postgres. SQLite file: URLs are not supported.",
    });
  }
}

export function createMarketplaceRepository(client?: PrismaClient): MarketplaceRepository {
  if (client) return createPrismaMarketplaceRepository(client);
  assertMarketplaceDurableConfig();
  if (shouldUsePrismaMarketplace()) {
    // Lazy load so pure unit tests do not construct Prisma.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { prisma } = require("@/lib/db") as typeof import("@/lib/db");
    return createPrismaMarketplaceRepository(prisma);
  }
  return createMemoryMarketplaceRepository();
}

export function getMarketplaceRepository(): MarketplaceRepository {
  assertMarketplaceDurableConfig();
  const mode = shouldUsePrismaMarketplace() ? "prisma" : "memory";
  if (!globalMarketplace.__noroMarketplaceRepo || globalMarketplace.__noroMarketplaceMode !== mode) {
    globalMarketplace.__noroMarketplaceRepo = createMarketplaceRepository();
    globalMarketplace.__noroMarketplaceMode = mode;
  }
  return globalMarketplace.__noroMarketplaceRepo;
}

/** Test helper: replace the process-wide marketplace repository. */
export function setMarketplaceRepositoryForTests(repo: MarketplaceRepository | null): void {
  if (repo) {
    globalMarketplace.__noroMarketplaceRepo = repo;
    globalMarketplace.__noroMarketplaceMode = "prisma";
  } else {
    globalMarketplace.__noroMarketplaceRepo = undefined;
    globalMarketplace.__noroMarketplaceMode = undefined;
  }
}

export function resetMarketplaceRepository(): void {
  resetMemoryMarketplaceRepository();
  globalMarketplace.__noroMarketplaceRepo = undefined;
  globalMarketplace.__noroMarketplaceMode = undefined;
}

/** @deprecated Prefer getMarketplaceRepository(); retained for test imports. */
export { getMemoryMarketplaceRepository };
