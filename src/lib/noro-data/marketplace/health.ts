/**
 * Marketplace operational health snapshot (no secrets, no file contents).
 */

import { existsSync } from "node:fs";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { sellerUploadsOpen } from "./policy";
import { isMarketplaceProductionRuntime, shouldUsePrismaMarketplace } from "./repository";
import { marketplaceRoot, assertMarketplaceStorageConfigured } from "./storage";
import { marketplaceWebhookSecret } from "./webhook";

export type MarketplaceHealth = {
  ok: boolean;
  purchasesEnabled: boolean;
  purchaseMode: string;
  sellerUploadsOpen: boolean;
  durableStore: "prisma" | "memory" | "unconfigured";
  storageRootConfigured: boolean;
  storageRootExists: boolean;
  webhookSecretConfigured: boolean;
  productionRuntime: boolean;
  blockers: string[];
};

export function getMarketplaceHealth(env: NodeJS.ProcessEnv = process.env): MarketplaceHealth {
  const blockers: string[] = [];
  let storageRootConfigured = true;
  try {
    assertMarketplaceStorageConfigured(env);
  } catch {
    storageRootConfigured = false;
    if (isMarketplaceProductionRuntime(env)) blockers.push("marketplace_storage_unconfigured");
  }

  let durableStore: MarketplaceHealth["durableStore"] = "memory";
  try {
    durableStore = shouldUsePrismaMarketplace(env) ? "prisma" : "memory";
    if (isMarketplaceProductionRuntime(env) && durableStore !== "prisma") {
      blockers.push("marketplace_requires_durable_store");
    }
  } catch {
    durableStore = "unconfigured";
    blockers.push("marketplace_database_unconfigured");
  }

  const root = storageRootConfigured ? marketplaceRoot() : "";
  const storageRootExists = Boolean(root && existsSync(root));
  if (isMarketplaceProductionRuntime(env) && storageRootConfigured && !storageRootExists) {
    blockers.push("marketplace_storage_missing");
  }

  const purchasesEnabled = marketplacePurchasesEnabled(env);
  const purchaseMode = marketplacePurchaseMode(env);
  const webhookSecretConfigured = Boolean(marketplaceWebhookSecret(env));
  if (purchasesEnabled && purchaseMode === "stripe_test" && !webhookSecretConfigured) {
    blockers.push("marketplace_webhook_unconfigured");
  }

  return {
    ok: blockers.length === 0,
    purchasesEnabled,
    purchaseMode,
    sellerUploadsOpen: sellerUploadsOpen(env),
    durableStore,
    storageRootConfigured,
    storageRootExists,
    webhookSecretConfigured,
    productionRuntime: isMarketplaceProductionRuntime(env),
    blockers,
  };
}
