import type { BillingContract } from './billing-state';

/** Bound checkouts can complete before a webhook records their subscription. */
export async function syncBoundCheckouts(
  contracts: BillingContract[],
  confirm: (sessionId: string) => Promise<{ ok: boolean }>,
) {
  let checked = 0, pending = 0;
  for (const contract of contracts) {
    if (!contract.sessionId || contract.terminal) continue;
    checked++;
    try { if (!(await confirm(contract.sessionId)).ok) pending++; }
    catch { pending++; }
  }
  return { checked, pending };
}
