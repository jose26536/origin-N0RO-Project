/**
 * Marketplace operational health snapshot (no secrets, no file contents).
 */

import { existsSync } from "node:fs";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { getMarketplaceConfigReport } from "./config";
import { marketplaceConnectReadiness } from "./connect";
import { marketplacePayoutsEnabled } from "./payouts";
import { sellerUploadsOpen } from "./policy";
import { isMarketplaceProductionRuntime, shouldUsePrismaMarketplace } from "./repository";
import { marketplaceStripeSecretKey } from "./stripe-checkout";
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
  stripeTestKeyConfigured: boolean;
  stripeTestKeyBlocker: string | null;
  connectPayoutsEnabled: false;
  readyForStripeTestCheckout: boolean;
  missingExternalActions: string[];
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
  const keyStatus = marketplaceStripeSecretKey(env);
  const stripeTestKeyConfigured = keyStatus.configured;
  const stripeTestKeyBlocker = keyStatus.configured ? null : keyStatus.reason;
  if (purchasesEnabled && purchaseMode === "stripe_test" && !webhookSecretConfigured) {
    blockers.push("marketplace_webhook_unconfigured");
  }
  if (purchasesEnabled && purchaseMode === "stripe_test" && !stripeTestKeyConfigured) {
    blockers.push("marketplace_stripe_test_key_unconfigured");
  }
  // Connect readiness is informational; payouts stay off.
  void marketplaceConnectReadiness(env);
  const config = getMarketplaceConfigReport(env);
  if (marketplacePayoutsEnabled(env)) {
    // Surface unexpected payout enablement as a blocker in production.
    if (isMarketplaceProductionRuntime(env) && purchaseMode !== "stripe_test") {
      blockers.push("marketplace_payouts_enabled_without_stripe_test");
    }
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
    stripeTestKeyConfigured,
    stripeTestKeyBlocker,
    connectPayoutsEnabled: false,
    readyForStripeTestCheckout: config.readyForStripeTestCheckout,
    missingExternalActions: config.missingExternalActions,
    productionRuntime: isMarketplaceProductionRuntime(env),
    blockers,
  };
}
