import { getStore } from "./store";
import { CANDIDATES, CAPABILITIES } from "./catalog";
import { PORTFOLIO_POLICY } from "./policy";
import { portfolioMetrics } from "./metrics";

export async function operatorPayload() {
  const store = getStore();
  return {
    ok: true as const,
    metrics: await portfolioMetrics(store),
    capabilities: CAPABILITIES,
    candidates: CANDIDATES,
    policy: PORTFOLIO_POLICY,
    kill: await store.listKill(),
    tickets: await store.listAllTickets(),
  };
}
