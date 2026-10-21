import { requireInternalOperator } from "@/lib/auth/guards";
import { requireAccount } from "@/lib/noro-data/console-session";
import type { MarketplaceDeps } from "./service";
import { getMarketplaceRepository } from "./repository";
import type { MarketplaceProfile, MarketplaceRole } from "./types";

export type MarketplaceProfileGate =
  | { ok: true; accountId: string; profile: MarketplaceProfile }
  | { ok: false; code: "unauthorized" | "forbidden" | "profile_required" };

export async function requireMarketplaceAccount() {
  const account = await requireAccount();
  if (!account) return null;
  return account;
}

/**
 * Authenticate + optionally role-gate a marketplace profile.
 * - No session → unauthorized (401)
 * - Session but no marketplace profile → profile_required (403)
 * - Profile exists but wrong role → forbidden (403)
 */
export async function requireMarketplaceProfile(
  roles?: MarketplaceRole[],
  deps?: MarketplaceDeps,
): Promise<MarketplaceProfileGate> {
  const account = await requireMarketplaceAccount();
  if (!account) return { ok: false, code: "unauthorized" };
  const repo = deps?.repo ?? getMarketplaceRepository();
  const profile = await repo.getProfileByAccount(account.id);
  if (!profile) return { ok: false, code: "profile_required" };
  if (roles && !roles.includes(profile.role)) return { ok: false, code: "forbidden" };
  return { ok: true, accountId: account.id, profile };
}

/** Admin = marketplace admin role OR internal operator key. */
export async function requireMarketplaceAdmin(
  deps?: MarketplaceDeps,
): Promise<{ accountId: string; via: "role" | "operator" } | null> {
  try {
    await requireInternalOperator();
    const account = await requireMarketplaceAccount();
    return { accountId: account?.id ?? "operator", via: "operator" };
  } catch {
    /* fall through to role */
  }
  const gated = await requireMarketplaceProfile(["admin"], deps);
  if (!gated.ok) return null;
  return { accountId: gated.accountId, via: "role" };
}
