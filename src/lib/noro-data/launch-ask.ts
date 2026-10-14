import type { NoroDataStore } from "./store";
import type { NoroProductId } from "./types";
import { askNoro } from "./owned-network/agents/ask";
import { recordResearchOutcome } from "./owned-network/agents/research-memory";
import { launchQuotaContext } from "./launch-quota";

export async function launchAsk(store: NoroDataStore, accountId: string, text: string, product: NoroProductId, requestId?: string) {
  const account = await store.getAccount(accountId);
  if (!account || account.killSwitch) return null;
  if (await store.hitRateLimit(`launch-ask:${accountId}`, 20)) return null;
  const quota = await launchQuotaContext(accountId, product);
  const remaining = Math.max(0, quota.limit - await store.quotaUsed(quota.bucket));
  if (remaining === 0) return null;
  const reserved = product === "leads" ? 0 : 1;
  if (reserved && !await store.adjustQuota(quota.bucket, reserved, quota.limit)) return null;
  let billed = reserved;
  try {
    const asked = await askNoro({ sessionId: accountId, accountId, requestId, text, product, refine: false, maxResults: product === "leads" ? remaining : undefined });
    if (product === "leads") {
      asked.results = asked.results.slice(0, remaining);
      asked.coverage.matched = asked.results.length;
      // Do not expose unmetered results through the internal conversation object.
      asked.session.hits = asked.results;
      if (asked.results.length && !await store.adjustQuota(quota.bucket, asked.results.length, quota.limit)) return null;
      billed = asked.results.length;
    }
    const summary = asked.brain.synthesis;
    await store.recordUsage({ accountId, keyId: "launch", endpoint: product === "leads" ? "LEADS_RUNS" : product === "api" ? "API_RUNS" : "ASK_RUNS", provider: "noro-store", credits: 0, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok", origin: "STORE_HIT", errorCode: asked.results.length ? undefined : "empty_result" });
    const { countTrialUsage } = await import("./launch-funnel");
    await countTrialUsage(accountId, product, product === "leads" ? asked.results.length : 1);
    if (asked.brain.outcome) {
      try {
        const id = await recordResearchOutcome(store, accountId, asked.brain.outcome);
        asked.brain.memory = { STATUS: `RECORDED:${id}` };
      } catch {
        // An observed result remains truthful when the existing persistence adapter is unavailable.
        asked.brain.memory = { STATUS: "BLOCKED" };
        asked.brain.errors.push({ code: "outcome_memory_unavailable" });
      }
    }
    return { ...asked, summary, uncertainty: "Coverage is limited to stored records. A match is not proof of financial health, current hiring or buying intent. Conflicts and missing evidence are shown per company." };
  } catch (error) {
    if (billed && !await store.adjustQuota(quota.bucket, -billed, quota.limit)) throw new Error("quota_refund_failed");
    throw error;
  }
}
