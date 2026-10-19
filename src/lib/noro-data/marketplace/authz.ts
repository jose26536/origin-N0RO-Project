import { requireInternalOperator } from "@/lib/auth/guards";
import { requireAccount } from "@/lib/noro-data/console-session";
import type { MarketplaceDeps } from "./service";
import { getMemoryMarketplaceRepository } from "./memory-repository";
import type { MarketplaceProfile, MarketplaceRole } from "./types";

export async function requireMarketplaceAccount() {
  const account = await requireAccount();
  if (!account) return null;
  return account;
}

export async function requireMarketplaceProfile(
  roles?: MarketplaceRole[],
  deps?: MarketplaceDeps,
): Promise<{ accountId: string; profile: MarketplaceProfile } | null> {
  const account = await requireMarketplaceAccount();
  if (!account) return null;
  const repo = deps?.repo ?? getMemoryMarketplaceRepository();
  const profile = await repo.getProfileByAccount(account.id);
  if (!profile) return null;
  if (roles && !roles.includes(profile.role)) return null;
  return { accountId: account.id, profile };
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
  if (!gated) return null;
  return { accountId: gated.accountId, via: "role" };
}
