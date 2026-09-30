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
  const { bucket, limit } = await launchQuotaContext(accountId, product);
  if (limit === 0) return false;
  return store.adjustQuota(bucket, amount, limit);
}

export async function launchQuotaContext(accountId: string, product: LaunchProduct) {
  const contract = await activeLaunchContract(accountId, product);
  if (contract?.status === "trialing") return { bucket: `launch-trial:${product}:${accountId}:${contract.id}`, limit: LAUNCH_OFFERS[product].free, period: "trial" };
  return contract
    ? { bucket: `launch-paid:${product}:${accountId}:${contract.id}:${contract.periodStart}`, limit: LAUNCH_OFFERS[product].limit, period: "month" }
    : { bucket: quotaBucket(accountId, product), limit: 0, period: "locked" };
}
