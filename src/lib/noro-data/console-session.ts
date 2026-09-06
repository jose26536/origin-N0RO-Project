import { cookies } from "next/headers";
import { getStore } from "@/lib/noro-data/store";
import { CAPABILITIES } from "@/lib/noro-data/catalog";
import { CREDIT_PACKS, PORTFOLIO_POLICY } from "@/lib/noro-data/policy";

export const SESSION_COOKIE = "noro_data_sid";

export async function readAccountId() {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

export async function requireAccount() {
  const id = await readAccountId();
  if (!id) return null;
  return getStore().accounts.get(id) ?? null;
}

export function consoleSnapshot(accountId: string) {
  const store = getStore();
  const account = store.accounts.get(accountId);
  if (!account) return null;
  const keys = [...store.keys.values()]
    .filter((k) => k.accountId === accountId)
    .map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      revokedAt: k.revokedAt,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      plaintextOnce: k.plaintextOnce ?? null,
    }));
  const usage = store.usage.filter((e) => e.accountId === accountId).slice(-50).reverse();
  const tickets = store.tickets.filter((t) => t.accountId === accountId).reverse();
  const ledger = store.ledger.filter((e) => e.accountId === accountId).slice(-30).reverse();
  const nearCeiling =
    account.creditBalance <= Math.max(25, PORTFOLIO_POLICY.freeTierCredits * 0.15);
  return {
    account,
    keys,
    usage,
    tickets,
    ledger,
    nearCeiling,
    capabilities: CAPABILITIES,
    packs: CREDIT_PACKS,
    policy: PORTFOLIO_POLICY,
  };
}
