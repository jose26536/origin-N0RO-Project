import type { PrismaClient } from "@prisma/client";
import { shouldUsePrismaStore } from "@/lib/noro-data/store";
import { createMemoryMarketplaceRepository, getMemoryMarketplaceRepository, resetMemoryMarketplaceRepository } from "./memory-repository";
import { createPrismaMarketplaceRepository } from "./prisma-repository";
import type { MarketplaceRepository } from "./types";

const globalMarketplace = globalThis as unknown as {
  __noroMarketplaceRepo?: MarketplaceRepository;
  __noroMarketplaceMode?: "memory" | "prisma";
};

/**
 * Marketplace persistence selection.
 * - NORO_MARKETPLACE_STORE=memory|prisma forces a mode
 * - otherwise follows shouldUsePrismaStore() (DATABASE_URL + test conventions)
 *
 * In-memory metadata is lost on process restart. Prisma persists profiles, datasets,
 * scan reports, rights, evidence metadata, WARN acceptance, publication status, audits.
 * Raw files remain under NORO_DATA_ROOT/marketplace (disk), not DB rows.
 */
export function shouldUsePrismaMarketplace(): boolean {
  const forced = process.env.NORO_MARKETPLACE_STORE?.trim().toLowerCase();
  if (forced === "memory") return false;
  if (forced === "prisma") return true;
  return shouldUsePrismaStore();
}

export function createMarketplaceRepository(client?: PrismaClient): MarketplaceRepository {
  if (client) return createPrismaMarketplaceRepository(client);
  if (shouldUsePrismaMarketplace()) {
    // Lazy load so pure unit tests do not construct Prisma.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { prisma } = require("@/lib/db") as typeof import("@/lib/db");
    return createPrismaMarketplaceRepository(prisma);
  }
  return createMemoryMarketplaceRepository();
}

export function getMarketplaceRepository(): MarketplaceRepository {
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
