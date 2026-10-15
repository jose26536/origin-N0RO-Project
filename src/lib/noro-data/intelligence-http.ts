import { observedResponse } from "./observability-flow";
import { observeBehavior } from "./behavior-request";
import type { NextRequest } from "next/server";
import { parseBearer, resolveRequestId, parseJsonObject, NORO_DATA_MAX_BODY_BYTES } from "./http";
import {
  bootstrapEcbHistory,
  companyEntityId,
  entityPayload,
  getKnowledgeStore,
  intelligenceEnvelope,
  SIGNAL_VERSION,
  topicEntityId,
  websiteEntityId,
  type KnowledgeStore,
} from "./intelligence";
import { getRuntime } from "./runtime";
import type { NoroDataStore } from "./store";
import { intelligencePlanById } from "./products";
import { withNoroCoreResponse } from "./response";

export type IntelHttpResult = { status: number; body: Record<string, unknown> };

function fail(
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
): IntelHttpResult {
  const requestId =
    typeof extra?.requestId === "string" && String(extra.requestId).trim()
      ? String(extra.requestId)
      : resolveRequestId(null);
  const rest = { ...(extra ?? {}) };
  delete rest.requestId;
  return {
    status,
    body: {
      ok: false,
      requestId,
      request_id: requestId,
      code,
      message,
      fabricated: false,
      ...rest,
    },
  };
}

async function auth(
  store: NoroDataStore,
  authorization: string | null | undefined,
  sessionAccountId?: string,
): Promise<{ ok: true; accountId: string; keyId: string; credits: number } | IntelHttpResult> {
  if (sessionAccountId) {
    const account = await store.getAccount(sessionAccountId);
    if (!account) return fail(401, "unauthorized", "Account not found.");
    if (account.killSwitch) return fail(423, "kill_switch", "This account is paused.");
    const key = await store.findActiveKey(sessionAccountId);
    return { ok: true, accountId: account.id, keyId: key?.id ?? "session", credits: account.creditBalance };
  }
  const secret = parseBearer(authorization);
  const key = await store.findKey(secret);
  if (!key) return fail(401, "unauthorized", "API key is missing, revoked, or unknown.");
  const account = await store.getAccount(key.accountId);
  if (!account) return fail(401, "unauthorized", "Account not found.");
  if (account.killSwitch) return fail(423, "kill_switch", "This account is paused.");
  return { ok: true, accountId: account.id, keyId: key.id, credits: account.creditBalance };
}

export async function chargeIntelligence(
  store: NoroDataStore,
  accountId: string,
  credits: number,
  reason: string,
  endpoint: string,
  requestId: string,
): Promise<true | IntelHttpResult> {
  const account = await store.getAccount(accountId);
  if (!account) return fail(401, "unauthorized", "Account not found.");
  if (account.creditBalance < credits) {
    return fail(402, "insufficient_credits", "Prepaid balance cannot cover this intelligence operation. Upstream was not called.");
  }
  const debited = await store.debit(accountId, credits, reason, endpoint, requestId);
  if (!debited.ok) {
    return fail(402, "insufficient_credits", "Prepaid balance cannot cover this intelligence operation. Upstream was not called.");
  }
  await store.recordUsage({ accountId, keyId: "intelligence", endpoint, provider: "noro-owned",
    credits, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok", origin: "STORE_HIT" });
  return true;
}

async function persistGraph() {
  if (process.env.NODE_TEST_CONTEXT) return;
  try {
    const { prisma } = await import("@/lib/db");
    const { flushKnowledge } = await import("./intelligence-persist");
    await flushKnowledge(prisma);
  } catch {
    /* memory graph still valid for this process */
  }
}

export async function handleIntelligence(opts: Parameters<typeof handleLegacyIntelligence>[0]): Promise<IntelHttpResult> {
  const result = await handleLegacyIntelligence(opts);
  return { ...result, body: withNoroCoreResponse(result.body) };
}

async function handleLegacyIntelligence(opts: {
  store: NoroDataStore;
  authorization?: string | null;
  sessionAccountId?: string;
  method: string;
  resource: string;
  id?: string;
  input: Record<string, unknown>;
  clientRequestId?: string | null;
}): Promise<IntelHttpResult> {
  const requestId = resolveRequestId(opts.clientRequestId);
  const authed = await auth(opts.store, opts.authorization, opts.sessionAccountId);
  if ("status" in authed) {
    return {
      status: authed.status,
      body: { ...authed.body, requestId, request_id: requestId },
    };
  }
  const { activeLaunchContract } = await import("./billing-repository");
  const leadsWorkflow = opts.resource === "leads/icps" || opts.resource === "leads/discover";
  const accessProduct = opts.resource === "leads" || leadsWorkflow ? "leads" : opts.resource === "ask" && (opts.input.product === "api" || opts.input.product === "leads") ? opts.input.product : "intelligence";
  if (!await activeLaunchContract(authed.accountId, accessProduct)) return fail(402, "trial_required", "Start the selected product trial or manage billing.");
  const knowledge = getKnowledgeStore();
  const resource = opts.resource;

  if (resource === "enrichment") {
    if (opts.method !== "POST") return fail(405, "method_not_allowed", "Enrichment requires an explicit POST action.");
    const action = opts.input.action;
    if (action !== "people.enrich" && action !== "contacts.enrich" && action !== "companies.profile") return fail(400, "invalid_query", "Supported enrichment action required.");
    const { requestBrainEnrichment } = await import("./owned-network/agents/ask");
    const result = await requestBrainEnrichment({ store: opts.store, router: getRuntime().router, accountId: authed.accountId,
      keyId: opts.sessionAccountId ? "brain" : authed.keyId, requestId, product: "intelligence", action,
      input: opts.input, confirmPaid: opts.input.confirmPaid === true });
    return { status: 200, body: { ok: result.ok, requestId, data: result,
      provider: "provider" in result ? result.provider : null, availability: "availability" in result ? result.availability : { STATUS: "BLOCKED", PROVIDER_REQUIRED: "YES" },
      provenance: result.entities.map(e => e.provenance), errors: result.ok ? [] : [{ code: result.code ?? "enrichment_blocked" }] } };
  }

  if (resource === "continuous" || resource === "social") {
    if (opts.method !== "GET") return fail(405, "method_not_allowed", "Continuous Intelligence is a read-only stored-data view.");
    if (await opts.store.isKilled("global") || await opts.store.isKilled("intelligence")) return fail(423, "kill_switch", "Intelligence is paused.");
    if (await opts.store.hitRateLimit(`continuous:${authed.accountId}`, 20)) return fail(429, "rate_limited", "Intelligence rate limit exceeded.");
    const { continuousEntity, continuousWatchlist } = await import("./continuous");
    const { intelligenceAlerts } = await import("./alerts");
    if (resource === "social" && !opts.sessionAccountId) {
      const key = (await opts.store.listKeys(authed.accountId)).find(k => k.id === authed.keyId);
      if (!key || (key.scopes.length && !key.scopes.includes("*") && !key.scopes.includes("intelligence") && !key.scopes.includes("intelligence.history"))) return fail(403, "forbidden", "Key scope does not permit intelligence history.");
    }
    const entityId = String(opts.input.entityId ?? "");
    if (entityId) {
      const entity = knowledge.getEntity(entityId);
      if (!entity || entity.attributes.accountId) return fail(404, "not_found", "Public supported entity not found.");
    }
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "continuous", requestId);
    if (billed !== true) return billed;
    const entities = entityId ? [{ entityId, ...continuousEntity(entityId) }] : continuousWatchlist(authed.accountId);
    const alerts = intelligenceAlerts(authed.accountId).filter(a => !entityId || a.entityId === entityId);
    const hasObservations = entities.some(e => resource === "social" ? e.social.observations.length > 0 : e.history.length > 0);
    const data = { entities, alerts, ...(resource === "social" ? { social: entities.map(e => ({ entityId: e.entityId, ...e.social })), registry: (await import("./social")).socialRegistry() } : {}), availability: { STATUS: hasObservations ? "AVAILABLE" : "BLOCKED", PROVIDER_REQUIRED: hasObservations ? "NO" : "YES" }, externalNotifications: false };
    const account = await opts.store.getAccount(authed.accountId);
    return { status: 200, body: { ...intelligenceEnvelope({ requestId, origin: "DERIVED", data, creditsUsed: 1, creditsRemaining: account?.creditBalance ?? 0 }),
      provider: "noro-store", provenance: entities.flatMap(e => e.normalizedChanges.map(c => ({ entityId: e.entityId, evidence: c.evidence }))), availability: data.availability } };
  }

  if (leadsWorkflow) {
    if (!opts.sessionAccountId) {
      const key = (await opts.store.listKeys(authed.accountId)).find(k => k.id === authed.keyId);
      if (!key || (key.scopes.length && !key.scopes.includes("*") && !key.scopes.includes("leads.search"))) return fail(403, "forbidden", "Key scope does not permit Leads workflows.");
    }
    if (await opts.store.isKilled("global") || await opts.store.isKilled("leads.search")) return fail(423, "kill_switch", "Leads is paused.");
    if (await opts.store.hitRateLimit(`leads-workflow:${authed.accountId}`, 20)) return fail(429, "rate_limited", "Leads workflow rate limit exceeded.");
    try {
      if (resource === "leads/icps") {
        const { saveIcp, listIcps } = await import("./leads/icp");
        if (opts.method === "GET") return { status: 200, body: { ok: true, requestId, data: { icps: await listIcps(opts.store, authed.accountId) } } };
        if (opts.method === "POST") return { status: 200, body: { ok: true, requestId, data: { icp: await saveIcp(opts.store, authed.accountId, opts.input) } } };
      } else if (opts.method === "POST") {
        const { discoverLeads } = await import("./leads/discover");
        const result = await discoverLeads({ store: opts.store, accountId: authed.accountId, requestId, input: opts.input });
        return { ...result, body: { ...result.body, requestId } };
      }
      return fail(405, "method_not_allowed", "Unsupported Leads workflow method.");
    } catch (error) {
      const { ZodError } = await import("zod");
      if (error instanceof ZodError) return fail(400, "invalid_query", "Invalid ICP or discovery fields.", { errors: error.issues });
      if (error instanceof Error && error.message === "ICP limit reached") return fail(400, "plan_limit", error.message);
      return fail(503, "workflow_unavailable", "Leads workflow could not complete. No success was inferred.");
    }
  }

  if (resource === "trends" || resource === "rankings") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", resource, requestId);
    if (billed !== true) return billed;
    const topic = String(opts.input.topic ?? opts.input.category ?? "fx_pair");
    const category = topic === "fx" || topic === "foreign-exchange" ? "fx_pair" : topic;
    const timeWindow = String(opts.input.timeWindow ?? "available");
    const minConf = Number(opts.input.minimumConfidence ?? 0);
    const rankCategory = category === "fx_pair" ? "fx_pair" : category;

    async function rankedRows() {
      return knowledge.rebuildRankings(rankCategory, timeWindow)
        .filter((r) => {
          const expl = r.explanation as { confidence?: number };
          return (expl.confidence ?? 1) >= minConf;
        })
        .map((r) => {
          const entity = knowledge.getEntity(r.entityId);
          const signal = knowledge.signals.find((s) => s.entityId === r.entityId);
          return {
            topic: entity?.displayName ?? r.entityId,
            entityId: r.entityId,
            rank: r.rank,
            trendScore: r.score,
            growth: signal?.signals.growthRate ?? null,
            velocity: signal?.signals.velocity ?? null,
            momentum: signal?.signals.momentum ?? null,
            mentionCount: knowledge.relationships.filter((rel) => rel.toId === r.entityId && rel.kind === "TOPIC").length,
            sourceCoverage: signal?.signals.sourceCoverage ?? 1,
            freshness: signal?.signals.freshnessScore ?? null,
            confidence: signal?.signals.confidenceScore ?? 0,
            evidence: r.explanation,
            provenance: { rankingVersion: r.rankingVersion, inputObservationIds: r.inputObservationIds },
          };
        });
    }

    let rows = await rankedRows();
    if (rows.length === 0 && !process.env.NODE_TEST_CONTEXT) {
      try {
        await bootstrapEcbHistory(knowledge, { maxDays: 45 });
        rows = await rankedRows();
        void persistGraph();
      } catch {
        /* empty rankings stay honest when the ECB document is unavailable */
      }
    }
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "DERIVED",
        data: rows,
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? authed.credits - 1,
        method: "deterministic_timeseries",
        algorithmVersion: rows[0]?.provenance.rankingVersion,
        historyAvailable: knowledge.snapshots.length > 0,
        sourceCoverage: 1,
      }),
    };
  }

  if (resource === "changes") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "changes", requestId);
    if (billed !== true) return billed;
    const entityId = opts.id ? String(opts.id) : String(opts.input.entityId ?? "");
    const rows = knowledge.changes
      .filter((c) => !entityId || c.entityId === entityId)
      .slice(-100)
      .reverse();
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "DERIVED",
        data: rows,
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        method: "snapshot_diff",
        algorithmVersion: "change.v1",
        historyAvailable: true,
      }),
    };
  }

  if (resource === "entities") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "entities", requestId);
    if (billed !== true) return billed;
    if (opts.id) {
      const payload = entityPayload(knowledge, decodeURIComponent(opts.id));
      if (!payload) return fail(404, "not_found", "Entity not in NORO knowledge store.", { availability: "empty" });
      const account = await opts.store.getAccount(authed.accountId);
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "STORE_HIT",
          data: payload,
          creditsUsed: 1,
          creditsRemaining: account?.creditBalance ?? 0,
          observedAt: payload.freshness,
          historyAvailable: payload.historyAvailable,
          provenance: payload.provenance,
        }),
      };
    }
    const q = String(opts.input.q ?? opts.input.query ?? opts.input.type ?? "");
    const list = q
      ? knowledge.search(q, 50)
      : [...knowledge.entities.values()].slice(0, 50);
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "STORE_HIT",
        data: list,
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        historyAvailable: knowledge.snapshots.length > 0,
      }),
    };
  }

  if (resource === "companies") {
    const searchRequested =
      opts.id === "search" ||
      opts.input.action === "search" ||
      (!opts.id && !opts.input.domain && Boolean(opts.input.q ?? opts.input.query));
    if (searchRequested) {
      const result = await getRuntime().gateway.handle({
        apiKey: parseBearer(opts.authorization),
        sessionAccountId: opts.sessionAccountId,
        category: "companies",
        action: "search",
        input: opts.input,
      });
      return {
        status: result.ok ? 200 : result.code === "unauthorized" ? 401 : result.code === "insufficient_credits" ? 402 : 400,
        body: { ...result, payment_required: result.ok ? undefined : result.payment_required },
      };
    }
    const domain = decodeURIComponent(opts.id ?? String(opts.input.domain ?? "")).toLowerCase();
    if (!domain) return fail(400, "invalid_query", "domain is required");
    const owned = (await import("./owned-network/corpus")).getOwnedCorpus();
    const ownedHit =
      owned.getCompany(domain) ??
      owned.listCompanies().find((c) => c.id === domain || c.domain === domain || c.id.endsWith(`:${domain}`));
    const entity =
      (ownedHit ? knowledge.getEntity(ownedHit.id) : undefined) ??
      knowledge.getEntity(domain) ??
      knowledge.getEntity(websiteEntityId(domain)) ??
      knowledge.getEntity(companyEntityId(`domain:${domain}`)) ??
      knowledge.getEntity(`company:${domain}`) ??
      knowledge.getEntity(`company:own:dom:${domain}`) ??
      knowledge.search(domain, 5).find((e) => e.type === "company");
    const payload = entity ? entityPayload(knowledge, entity.id) : null;
    if (payload) {
      const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "companies", requestId);
      if (billed !== true) return billed;
      const account = await opts.store.getAccount(authed.accountId);
      knowledge.recordStoreHit();
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "STORE_HIT",
          data: payload,
          creditsUsed: 1,
          creditsRemaining: account?.creditBalance ?? 0,
          historyAvailable: payload.historyAvailable,
          provenance: payload.provenance,
        }),
      };
    }
    const result = await getRuntime().gateway.handle({
      apiKey: parseBearer(opts.authorization),
      sessionAccountId: opts.sessionAccountId,
      category: "companies",
      action: "profile",
      input: { ...opts.input, domain },
    });
    return {
      status: result.ok ? 200 : result.code === "unauthorized" ? 401 : result.code === "insufficient_credits" ? 402 : 400,
      body: { ...result, payment_required: result.ok ? undefined : result.payment_required },
    };
  }

  if (resource === "people" || resource === "leads") {
    const result = await getRuntime().gateway.handle({
      apiKey: parseBearer(opts.authorization),
      sessionAccountId: opts.sessionAccountId,
      category: resource,
      action: "search",
      input: opts.input,
    });
    return {
      status: result.ok ? 200 : result.code === "unauthorized" ? 401 : result.code === "insufficient_credits" ? 402 : 400,
      body: { ...result, payment_required: result.ok ? undefined : result.payment_required },
    };
  }

  if (resource === "signals") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "signals", requestId);
    if (billed !== true) return billed;
    const entityId = opts.id ? decodeURIComponent(opts.id) : String(opts.input.entityId ?? "");
    const rows = knowledge.signals.filter((s) => !entityId || s.entityId === entityId).slice(-100);
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "DERIVED",
        data: rows,
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        method: "signal.v1.delta",
        algorithmVersion: SIGNAL_VERSION,
        historyAvailable: knowledge.snapshots.length > 0,
      }),
    };
  }

  if (resource === "topics") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "topics", requestId);
    if (billed !== true) return billed;
    const topic = decodeURIComponent(opts.id ?? String(opts.input.topic ?? "foreign-exchange"));
    const entity = knowledge.getEntity(topicEntityId(topic)) ?? knowledge.search(topic, 1)[0];
    const payload = entity ? entityPayload(knowledge, entity.id) : null;
    const account = await opts.store.getAccount(authed.accountId);
    if (!payload) return fail(404, "not_found", "Topic not in store.");
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "STORE_HIT",
        data: payload,
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        historyAvailable: payload.historyAvailable,
      }),
    };
  }

  if (resource === "content" || resource === "videos" || resource === "channels") {
    const availability = {
      status: resource === "content" ? "LIVE" : "LIVE",
      storagePolicy: resource === "content" ? "ttl_cache_noro_owned" : "ttl_cache_noro_owned",
      historicalTrackingAllowed: false,
      note:
        resource === "content"
          ? "Content extract is a fetch service, not a historical corpus."
          : "YouTube Data API v3 is TTL-cached only. Derived view-growth intelligence is not computed (Developer Policies).",
    };
    const id = opts.id ?? String(opts.input.id ?? "");
    if (!id) {
      return fail(400, "invalid_query", "id is required", { availability });
    }
    const category = resource === "channels" ? "youtube" : resource === "videos" ? "youtube" : "web";
    const action = resource === "channels" ? "channel" : resource === "videos" ? "video" : "metadata";
    const result = await getRuntime().gateway.handle({
      apiKey: parseBearer(opts.authorization),
      category,
      action,
      input: resource === "content" ? { url: id } : { id },
    });
    return {
      status: result.ok ? 200 : result.code === "unauthorized" ? 401 : result.code === "insufficient_credits" ? 402 : 400,
      body: { ...result, availability, historyAvailable: false },
    };
  }

  if (resource === "mentions") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "mentions", requestId);
    if (billed !== true) return billed;
    const mentions = knowledge.relationships.filter((r) => r.kind === "TOPIC" || r.kind === "QUOTE" || r.kind === "BASE");
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin: "DERIVED",
        data: mentions.slice(-100),
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        method: "deterministic_join",
      }),
    };
  }

  if (resource === "watchlists") {
    if (opts.method === "GET" && !opts.id) {
      const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "watchlists", requestId);
      if (billed !== true) return billed;
      const account = await opts.store.getAccount(authed.accountId);
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "STORE_HIT",
          data: knowledge.listWatchlists(authed.accountId),
          creditsUsed: 1,
          creditsRemaining: account?.creditBalance ?? 0,
        }),
      };
    }
    if (opts.method === "GET" && opts.id) {
      const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "watchlists", requestId);
      if (billed !== true) return billed;
      const wl = knowledge.listWatchlists(authed.accountId).find((w) => w.id === opts.id);
      if (!wl) return fail(404, "not_found", "Watchlist not found for this account.");
      const account = await opts.store.getAccount(authed.accountId);
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "STORE_HIT",
          data: wl,
          creditsUsed: 1,
          creditsRemaining: account?.creditBalance ?? 0,
        }),
      };
    }
    if (opts.id && opts.method === "POST") {
      const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "watchlists", requestId);
      if (billed !== true) return billed;
      const key = String(opts.input.targetKey ?? opts.input.target ?? "");
      const type = String(opts.input.targetType ?? "fx_pair");
      const wl = knowledge.addWatchItem(opts.id, authed.accountId, key, type);
      if (!wl) return fail(404, "not_found", "Watchlist not found for this account.");
      await refreshWatchTargets(knowledge, [key]);
      void persistGraph();
      const account = await opts.store.getAccount(authed.accountId);
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "REFRESH",
          data: wl,
          creditsUsed: 1,
          creditsRemaining: account?.creditBalance ?? 0,
        }),
      };
    }
    if (opts.method === "POST") {
      const account = await opts.store.getAccount(authed.accountId);
      const plan = intelligencePlanById(account?.intelligencePlan);
      const existing = knowledge.listWatchlists(authed.accountId);
      if (existing.length >= plan.watchlists) {
        return fail(
          402,
          "plan_limit",
          `Watchlist limit reached for the ${plan.name} plan (${plan.watchlists}). Upgrade in Billing. ASSUMPTION list prices.`,
        );
      }
      const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "watchlists", requestId);
      if (billed !== true) return billed;
      const name = String(opts.input.name ?? "default").slice(0, 80);
      const wl = knowledge.createWatchlist(authed.accountId, name);
      const targets = Array.isArray(opts.input.targets)
        ? opts.input.targets
        : opts.input.target
          ? [opts.input.target]
          : [];
      const keys: string[] = [];
      for (const t of targets) {
        const rec = typeof t === "string" ? { key: t, type: "topic" } : (t as { key?: string; type?: string });
        if (rec.key) {
          knowledge.addWatchItem(wl.id, authed.accountId, String(rec.key), String(rec.type ?? "topic"));
          keys.push(String(rec.key));
        }
      }
      await refreshWatchTargets(knowledge, keys);
      const billedAccount = await opts.store.getAccount(authed.accountId);
      void persistGraph();
      return {
        status: 200,
        body: intelligenceEnvelope({
          requestId,
          origin: "DERIVED",
          data: wl,
          creditsUsed: 1,
          creditsRemaining: billedAccount?.creditBalance ?? 0,
        }),
      };
    }
  }

  if (resource === "ask") {
    const text = String(opts.input.q ?? opts.input.query ?? "").trim();
    if (!text) return fail(400, "invalid_query", "q is required");
    const { launchAsk } = await import("./launch-ask");
    const product = opts.input.product === "leads" || opts.input.product === "api" ? opts.input.product : "intelligence";
    const blocked: { code?: "account_paused" | "rate_limited" | "plan_limit" } = {};
    const result = await launchAsk(opts.store, authed.accountId, text, product, requestId, { blocked });
    if (!result) return blocked.code === "rate_limited" ? fail(429, "rate_limited", "Too many asks. Wait a minute and try again.") : fail(402, "plan_limit", "Trial or paid allowance unavailable/exhausted, or requests too frequent. Start a product trial or manage billing.");
    return { status: 200, body: { ok: true, requestId, data: result, provider: result.brain.provider,
      provenance: result.brain.provenance, availability: result.brain.availability, errors: result.brain.errors } };
  }

  if (resource === "search") {
    const billed = await chargeIntelligence(opts.store, authed.accountId, 1, "intelligence", "search", requestId);
    if (billed !== true) return billed;
    const query = String(opts.input.query ?? opts.input.q ?? "").trim();
    const storeHits = knowledge.search(query, 20).map((e) => ({
      origin: "STORE_HIT" as const,
      entityId: e.id,
      type: e.type,
      title: e.displayName,
      source: e.source,
    }));
    let origin: "STORE_HIT" | "REFRESH" | "UPSTREAM" | "DERIVED" = storeHits.length ? "STORE_HIT" : "DERIVED";
    if (storeHits.length === 0 && /^[A-Za-z]{3}$/.test(query)) {
      const gw = await getRuntime().gateway.handle({
        apiKey: parseBearer(opts.authorization),
        category: "fx",
        action: "latest",
        input: { base: query.toUpperCase() },
      });
      if (gw.ok) origin = gw.meta.origin === "STORE_HIT" ? "STORE_HIT" : "REFRESH";
    }
    const rankings = knowledge.rankings
      .filter((r) => knowledge.getEntity(r.entityId)?.displayName.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 10);
    const account = await opts.store.getAccount(authed.accountId);
    return {
      status: 200,
      body: intelligenceEnvelope({
        requestId,
        origin,
        data: { query, storeHits, rankings, note: "Store-first. Upstream only on miss for cleared sources." },
        creditsUsed: 1,
        creditsRemaining: account?.creditBalance ?? 0,
        historyAvailable: knowledge.snapshots.length > 0,
      }),
    };
  }

  if (resource === "asset") {
    return {
      status: 200,
      body: {
        ok: true,
        flywheel: knowledge.flywheel(),
        mcp: (await import("./intelligence")).MCP_TOOL_CONTRACT,
      },
    };
  }

  return fail(404, "unknown_capability", `${resource} is not an intelligence endpoint.`);
}

async function refreshWatchTargets(store: KnowledgeStore, keys: string[]) {
  const unique = [...new Set(keys)];
  const needsFx = unique.some((key) => key.startsWith("fxpair:") || /^[A-Z]{3}\/[A-Z]{3}$/.test(key));
  if (!needsFx) return;
  if (store.snapshots.length > 0) {
    store.recordStoreHit();
    return;
  }
  try {
    await bootstrapEcbHistory(store, { maxDays: 30 });
    store.recordProviderCall(0);
    void persistGraph();
  } catch {
    store.recordStoreHit();
  }
}

async function serveIntelResponse(
  request: { method: string; headers: { get(name: string): string | null }; json: () => Promise<unknown>; text?: () => Promise<string>; nextUrl?: { searchParams: URLSearchParams } },
  resource: string,
  id?: string,
) {
  const { getStore } = await import("./store");
  const { NextResponse } = await import("next/server");
  const store = getStore();
  if (!process.env.NODE_TEST_CONTEXT) {
    const { ensureOwnedCorpusReady } = await import("./owned-network/persist");
    await ensureOwnedCorpusReady();
  }
  let input: Record<string, unknown> = {};
  if (request.method === "GET") {
    request.nextUrl?.searchParams.forEach((value, key) => {
      input[key] = value;
    });
  } else if ((resource === "leads/icps" || resource === "leads/discover" || resource === "enrichment") && request.text) {
    const declared = Number(request.headers.get("content-length") ?? "0");
    const parsed = parseJsonObject(Number.isFinite(declared) && declared > NORO_DATA_MAX_BODY_BYTES ? "x".repeat(NORO_DATA_MAX_BODY_BYTES + 1) : await request.text());
    if (!parsed.ok) return NextResponse.json(withNoroCoreResponse(parsed.body), { status: parsed.status });
    input = parsed.value;
  } else {
    input = ((await request.json().catch(() => ({}))) as Record<string, unknown>) ?? {};
  }
  const result = await handleIntelligence({
    store,
    authorization: request.headers.get("authorization"),
    method: request.method,
    resource,
    id,
    input,
    clientRequestId: request.headers.get("x-request-id"),
  });
  if (resource !== "leads/icps" && result.status < 400 && result.body.ok !== false) {
    const leads = resource === "leads" || resource === "leads/discover";
    await observeBehavior(request as NextRequest, leads ? "leads_run" : "intelligence_run", leads ? "leads" : "intelligence");
  }
  const ridHeader = String(result.body.requestId ?? result.body.request_id ?? "");
  return NextResponse.json(result.body, {
    status: result.status,
    headers: ridHeader ? { "x-request-id": ridHeader } : undefined,
  });
}

export async function serveIntel(request: Parameters<typeof serveIntelResponse>[0], resource: string, id?: string) {
  // Configuration/list reads are not executions; authenticated GET searches/detail queries are.
  if (request.method === "GET" && (resource === "leads/icps" || resource === "watchlists")) return serveIntelResponse(request, resource, id);
  const product = resource === "leads" || resource === "leads/discover" ? "leads" : "intelligence";
  return observedResponse("product", () => serveIntelResponse(request, resource, id),
    (event, accountId, metadata) => observeBehavior(request as NextRequest, event, product, undefined, accountId, metadata));
}
