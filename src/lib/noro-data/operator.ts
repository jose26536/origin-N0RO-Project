import { getStore } from "./store";
import { CANDIDATES, CAPABILITIES } from "./catalog";
import { PORTFOLIO_POLICY } from "./policy";
import { portfolioMetrics } from "./metrics";

export function operatorPayload() {
  const store = getStore();
  return {
    ok: true as const,
    metrics: portfolioMetrics(store),
    capabilities: CAPABILITIES,
    candidates: CANDIDATES,
    policy: PORTFOLIO_POLICY,
    kill: [...store.kill],
    tickets: store.tickets,
  };
}
