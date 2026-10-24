import { activeLaunchContract } from "./billing-repository";
import type { NoroDataStore } from "./store";
import type { LaunchProduct } from "./launch-catalog";
import { LAUNCH_OFFERS } from "./launch-offers";
export const quotaBucket = (accountId: string, product: LaunchProduct) => `launch-free:${product}:${accountId}`;
export async function launchUsage(store: NoroDataStore, accountId: string, product: LaunchProduct) {
  const { bucket, limit, period } = await launchQuotaContext(accountId, product);
  const used = await store.quotaUsed(bucket);
  return { used, limit, remaining: Math.max(0, limit - used), period, unit: LAUNCH_OFFERS[product].unit };
}
export async function consumeLaunchQuota(store: NoroDataStore, accountId: string, product: LaunchProduct, amount = 1) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return false;
  const { bucket, limit } = await launchQuotaContext(accountId, product);
  if (limit === 0) return false;
  return store.adjustQuota(bucket, amount, limit);
}

/** Reserve atomically, but only completed actions keep their allowance debit. */
export async function withLaunchQuota<T extends { ok: boolean }>(
  store: NoroDataStore,
  context: { bucket: string; limit: number },
  run: () => Promise<T>,
): Promise<T | null> {
  if (context.limit <= 0 || !await store.adjustQuota(context.bucket, 1, context.limit)) return null;
  let completed = false;
  try {
    const result = await run();
    completed = result.ok;
    return result;
  } finally {
    // Use the reserved period even if billing changes while the operation runs.
    if (!completed && !await store.adjustQuota(context.bucket, -1, context.limit)) throw new Error("quota_refund_failed");
  }
}

export async function launchQuotaContext(accountId: string, product: LaunchProduct) {
  const contract = await activeLaunchContract(accountId, product);
  if (contract?.status === "trialing") return { bucket: `launch-trial:${product}:${accountId}:${contract.id}`, limit: LAUNCH_OFFERS[product].free, period: "trial" };
  return contract
    ? { bucket: `launch-paid:${product}:${accountId}:${contract.id}:${contract.periodStart}`, limit: LAUNCH_OFFERS[product].limit, period: "month" }
    : { bucket: quotaBucket(accountId, product), limit: 0, period: "locked" };
}

/** Charge each company id once per period. Concurrent re-runs of the same ids do not double-bill. */
export async function chargeCompaniesOnce(store: NoroDataStore, context: { bucket: string; limit: number }, companyIds: string[]) {
  if (context.limit <= 0) return null;
  const marker = (id: string) => `${context.bucket}:company:${id}`, fresh: string[] = [];
  for (const id of new Set(companyIds)) if (await store.adjustQuota(marker(id), 1, 1)) fresh.push(id);
  const unmark = async () => { for (const id of fresh) await store.adjustQuota(marker(id), -1, 1); };
  if (fresh.length && !await store.adjustQuota(context.bucket, fresh.length, context.limit)) { await unmark(); return null; }
  return {
    charged: fresh.length,
    async refund() {
      if (fresh.length && !await store.adjustQuota(context.bucket, -fresh.length, context.limit)) throw new Error("quota_refund_failed");
      await unmark();
    },
  };
}
