/**
 * Seller approval, quotas, and upload-open gates.
 * Deny-by-default: unverified sellers cannot create/import datasets.
 */

import { isMarketplaceProductionRuntime } from "./repository";
import type { MarketplaceProfile } from "./types";

/** Max datasets a single seller may own (non-deleted). */
export const MARKETPLACE_MAX_DATASETS_PER_SELLER = 25;
/** Max aggregate upload bytes per seller (imports + evidence). */
export const MARKETPLACE_MAX_STORAGE_BYTES_PER_SELLER = 250 * 1024 * 1024; // 250 MiB
/** Max imports started per seller per rolling window. */
export const MARKETPLACE_IMPORT_RATE_LIMIT = 20;
export const MARKETPLACE_IMPORT_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export function sellerAllowlist(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const raw = env.NORO_MARKETPLACE_SELLER_ALLOWLIST?.trim() ?? "";
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Explicit release flag — even VERIFIED sellers need this (or allowlist) in production. */
export function sellerUploadsOpen(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NORO_MARKETPLACE_SELLER_UPLOADS_OPEN ?? "0").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

export function isSellerAllowlisted(
  accountId: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return sellerAllowlist(env).has(accountId);
}

/**
 * Whether a profile may create datasets / import files.
 * - admin: always
 * - seller: VERIFIED, or allowlisted (allowlist implies operational approval)
 * - production: additionally requires uploads-open OR allowlist (deny public flood)
 * - unit tests (NODE_TEST_CONTEXT): VERIFIED or allowlist; seed helpers verify sellers
 */
export function sellerMayOperate(
  profile: MarketplaceProfile | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): { ok: true } | { ok: false; code: string; message: string } {
  if (!profile) {
    return { ok: false, code: "profile_required", message: "Marketplace profile required." };
  }
  if (profile.role === "admin") return { ok: true };
  if (profile.role !== "seller") {
    return { ok: false, code: "seller_role_required", message: "Seller role required." };
  }

  const allowlisted = isSellerAllowlisted(profile.accountId, env);
  const verified = profile.verificationStatus === "VERIFIED";

  if (!verified && !allowlisted) {
    return {
      ok: false,
      code: "seller_not_approved",
      message:
        "Seller account is not approved yet. An administrator must verify your seller profile before you can upload datasets.",
    };
  }

  if (isMarketplaceProductionRuntime(env) && !sellerUploadsOpen(env) && !allowlisted) {
    return {
      ok: false,
      code: "seller_uploads_closed",
      message:
        "Seller uploads are closed in this environment. Contact N0RO for an invite, or wait until uploads are explicitly opened.",
    };
  }

  return { ok: true };
}

export function assertSellerQuota(input: {
  datasetCount: number;
  storageBytes: number;
  maxDatasets?: number;
  maxStorageBytes?: number;
}): void {
  const maxD = input.maxDatasets ?? MARKETPLACE_MAX_DATASETS_PER_SELLER;
  const maxB = input.maxStorageBytes ?? MARKETPLACE_MAX_STORAGE_BYTES_PER_SELLER;
  if (input.datasetCount >= maxD) {
    throw Object.assign(new Error("seller_dataset_quota"), {
      code: "seller_dataset_quota",
      message: `Dataset quota reached (${maxD}). Delete or withdraw a dataset before creating another.`,
    });
  }
  if (input.storageBytes >= maxB) {
    throw Object.assign(new Error("seller_storage_quota"), {
      code: "seller_storage_quota",
      message: `Storage quota reached (${maxB} bytes). Delete unused uploads before importing more.`,
    });
  }
}
