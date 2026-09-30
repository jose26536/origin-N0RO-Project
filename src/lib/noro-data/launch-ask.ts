import type { NoroDataStore } from "./store";
import type { NoroProductId } from "./types";
import { askNoro } from "./owned-network/agents/ask";
import { groundedAiSummary } from "./architecture";
import { consumeLaunchQuota, launchUsage, launchQuotaContext } from "./launch-quota";

export async function launchAsk(store: NoroDataStore, accountId: string, text: string, product: NoroProductId, refine = false) {
  const account = await store.getAccount(accountId);
  if (!account || account.killSwitch) return null;
  if (await store.hitRateLimit(`launch-ask:${accountId}`, 20)) return null;
  const usage = await launchUsage(store, accountId, product);
  if (usage.remaining === 0) return null;
  const quota = await launchQuotaContext(accountId, product);
  const reserved = product === "leads" ? 0 : 1;
  if (reserved && !(await consumeLaunchQuota(store, accountId, product))) return null;
  try {
    const asked = await askNoro({ sessionId: accountId, text, product, refine });
    if (product === "leads") {
      asked.results = asked.results.slice(0, usage.remaining);
      asked.coverage.matched = asked.results.length;
      // Do not expose unmetered results through the internal conversation object.
      asked.session.hits = asked.results;
      if (asked.results.length && !(await consumeLaunchQuota(store, accountId, product, asked.results.length))) return null;
    }
    const summary = groundedAiSummary({ product, query: text, matched: asked.results.length, searched: asked.coverage.searched, names: asked.results.map(h => h.name), inventedRows: false });
    await store.recordUsage({ accountId, keyId: "launch", endpoint: product === "leads" ? "LEADS_RUNS" : product === "api" ? "API_RUNS" : "ASK_RUNS", provider: "noro-store", credits: 0, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok", origin: "STORE_HIT", errorCode: asked.results.length ? undefined : "empty_result" });
    const { countTrialUsage } = await import("./launch-funnel");
    await countTrialUsage(accountId, product, product === "leads" ? asked.results.length : 1);
    return { ...asked, summary, uncertainty: "Coverage is limited to stored records. A match is not proof of financial health, current hiring or buying intent. Conflicts and missing evidence are shown per company." };
  } catch (error) {
    if (reserved) await store.adjustQuota(quota.bucket, -reserved, quota.limit);
    throw error;
  }
}
