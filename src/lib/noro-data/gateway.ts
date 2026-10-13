import { canonicalKeyFor } from "./canonical";
import { capabilityByPath } from "./catalog";
import { assertEconomicallySafe } from "./cost-safety";
import {
  assertCustomerCanFund,
  buildMarginRecord,
  decideProviderRoute,
  getCostEngine,
  quoteForRoute,
} from "./cost-engine";
import { resolveFromStore } from "./engine";
import { resolveRequestId } from "./http";
import { flattenNormalized, ProviderRouter } from "./router";
import type { NoroDataStore } from "./store";
import type { DataProvider, GatewayResponse } from "./types";
import { launchQuotaContext, withLaunchQuota } from "./launch-quota";

function allowanceDenied(requestId: string): GatewayResponse {
  return { ok: false, requestId, code: "insufficient_credits", message: "API allowance exhausted or product trial required.", fabricated: false };
}

export type GatewayDeps = {
  store: NoroDataStore;
  router: ProviderRouter;
};

export function createGateway(deps: GatewayDeps) {
  return {
    async handle(opts: {
      apiKey?: string;
      sessionAccountId?: string;
      category: string;
      action: string;
      input: Record<string, unknown>;
      idempotencyKey?: string;
      clientRequestId?: string | null;
    }): Promise<GatewayResponse> {
      const id = resolveRequestId(opts.clientRequestId);
      const key = opts.apiKey
        ? await deps.store.findKey(opts.apiKey)
        : opts.sessionAccountId
          ? await deps.store.findActiveKey(opts.sessionAccountId)
          : undefined;
      if (!key) {
        return {
          ok: false,
          requestId: id,
          code: "unauthorized",
          message: "API key is missing, revoked, or unknown.",
          fabricated: false,
        };
      }
      const account = await deps.store.getAccount(key.accountId);
      if (!account) {
        return {
          ok: false,
          requestId: id,
          code: "unauthorized",
          message: "Account not found.",
          fabricated: false,
        };
      }
      if (account.killSwitch || (await deps.store.isKilled(key.accountId))) {
        return {
          ok: false,
          requestId: id,
          code: "kill_switch",
          message: "This account is paused by the operator kill switch.",
          fabricated: false,
        };
      }

      const spec = capabilityByPath(opts.category, opts.action);
      if (!spec) {
        return {
          ok: false,
          requestId: id,
          code: "unknown_capability",
          message: `${opts.category}.${opts.action} is not a V1 capability.`,
          fabricated: false,
        };
      }
      if ((await deps.store.isKilled(spec.id)) || (await deps.store.isKilled("global"))) {
        return {
          ok: false,
          requestId: id,
          code: "kill_switch",
          message: `${spec.id} is paused by the operator kill switch.`,
          fabricated: false,
        };
      }
      if (!["internal-beta", "paid-beta", "live", "building"].includes(spec.state)) {
        return {
          ok: false,
          requestId: id,
          code: "capability_not_served",
          message: `${spec.id} is ${spec.state} and is not served.`,
          fabricated: false,
        };
      }
      if (
        key.scopes.length > 0 &&
        !key.scopes.includes("*") &&
        !key.scopes.includes(spec.id)
      ) {
        return {
          ok: false,
          requestId: id,
          code: "forbidden_scope",
          message: "This API key is not scoped for that capability.",
          fabricated: false,
        };
      }

      // Replays cannot bypass a canceled or expired product entitlement.
      const quota = await launchQuotaContext(account.id, "api");
      if (quota.limit === 0) return allowanceDenied(id);
      if (opts.idempotencyKey) {
        const cached = await deps.store.getIdempotentResponse(account.id, opts.idempotencyKey);
        if (cached && cached.ok === true) {
          return cached as unknown as GatewayResponse;
        }
      }

      const rateBucket = `${key.id}:${spec.id}`;
      if (await deps.store.hitRateLimit(rateBucket, spec.rateLimitPerMinute)) {
        await deps.store.recordUsage({
          accountId: account.id,
          keyId: key.id,
          endpoint: spec.id,
          provider: "gateway",
          credits: 0,
          cogsUsd: 0,
          latencyMs: 0,
          cacheHit: false,
          status: "error",
          errorCode: "rate_limited",
        });
        return {
          ok: false,
          requestId: id,
          code: "rate_limited",
          message: `Rate limit exceeded for ${spec.id} (${spec.rateLimitPerMinute}/min).`,
          fabricated: false,
        };
      }

      // The launch API includes stored company search; acquisition remains separately funded.
      if (spec.id === "companies.search" && !opts.input.confirmPaid && !opts.input.confirm && !opts.input.premium) {
        const result = await withLaunchQuota<GatewayResponse>(deps.store, quota, async () => {
        const { runB2b } = await import("./b2b");
        const started = Date.now();
        const routed = await runB2b({ spec, input: { ...opts.input, storeOnly: true }, router: deps.router, data: deps.store.data });
        if (!routed.result.ok) return { ok: false, requestId: id, code: routed.result.code, message: routed.result.message, fabricated: false };
        const flat = flattenNormalized(routed.result);
        const empty = Array.isArray(flat.data.companies) && flat.data.companies.length === 0;
        await deps.store.recordUsage({ accountId: account.id, keyId: key.id, endpoint: spec.id, provider: routed.providerId, credits: 0, cogsUsd: 0, latencyMs: Date.now() - started, cacheHit: true, status: "ok", origin: routed.origin, errorCode: empty ? "empty_result" : undefined });
        const { countTrialUsage } = await import("./launch-funnel");
        await countTrialUsage(account.id, "api", 1);
        await deps.store.touchKey(key.id);
        const body: GatewayResponse = { ok: true, requestId: id, capability: spec.id, data: flat.data, fieldProvenance: flat.fieldProvenance, meta: { provider: routed.providerId, cached: true, creditsCharged: 0, creditBalance: account.creditBalance, freshnessSlaSeconds: spec.freshnessSlaSeconds, commerciallyRedistributable: spec.commerciallyRedistributable, origin: routed.origin, source: routed.source } };
        if (opts.idempotencyKey) await deps.store.putIdempotentResponse(account.id, opts.idempotencyKey, body as unknown as Record<string, unknown>);
        return body;
        });
        return result ?? allowanceDenied(id);
      }

      const peekable = !["content.search", "search.multi", "social.search", "sim.paid"].includes(
        spec.id,
      );
      const confirmPaid = Boolean(opts.input.confirmPaid ?? opts.input.confirm ?? opts.input.premium);
      if (
        (spec.id === "people.enrich" || spec.id === "contacts.enrich") &&
        !confirmPaid
      ) {
        const previewQuote = quoteForRoute({
          route: "PAID_UPSTREAM_CUSTOMER_FUNDED",
          catalogCredits: spec.credits,
          estimatedProviderCostUsd: spec.internalCogsUsd.amountUsd,
        });
        return {
          ok: true,
          requestId: id,
          capability: spec.id,
          data: {
            estimate: true,
            confirmRequired: true,
            credits: previewQuote.credits,
            providerCostUsd: previewQuote.providerCostUsd,
            note: "Premium people/contact enrichment requires confirmPaid=true and prepaid balance. Provider was not called.",
            guessed: false,
          },
          fieldProvenance: {},
          meta: {
            provider: spec.primaryProviderId,
            cached: true,
            creditsCharged: 0,
            creditBalance: account.creditBalance,
            freshnessSlaSeconds: spec.freshnessSlaSeconds,
            commerciallyRedistributable: spec.commerciallyRedistributable,
            origin: "DERIVED",
            quote: previewQuote,
            freshness: "fresh",
            attribution: null,
            source: "NORO Data Store",
          },
        };
      }
      const fresh = peekable
        ? await deps.store.data.getFresh(canonicalKeyFor(spec.id, opts.input))
        : undefined;
      const estimatedCost =
        spec.id === "sim.paid"
          ? Number(opts.input.forceCostUsd ?? spec.internalCogsUsd.amountUsd)
          : fresh
            ? 0
            : spec.internalCogsUsd.amountUsd;
      const route = decideProviderRoute({
        storeFresh: Boolean(fresh),
        derived: spec.id === "fx.convert" && Boolean(fresh),
        estimatedProviderCostUsd: Number.isFinite(estimatedCost) ? estimatedCost : spec.internalCogsUsd.amountUsd,
        spendKind:
          spec.id === "sim.paid"
            ? "synthetic"
            : fresh
              ? "free"
              : spec.internalCogsUsd.amountUsd > 0
                ? "paid"
                : "free",
      });
      const quote = quoteForRoute({
        route,
        catalogCredits: spec.credits,
        estimatedProviderCostUsd: Number.isFinite(estimatedCost) ? estimatedCost : spec.internalCogsUsd.amountUsd,
      });
      const economic = assertEconomicallySafe(quote);
      if (!economic.ok) {
        return {
          ok: false,
          requestId: id,
          code: economic.code,
          message: economic.message,
          fabricated: false,
        };
      }

      if (getCostEngine().config.killSwitch && route === "PAID_UPSTREAM_CUSTOMER_FUNDED") {
        return {
          ok: false,
          requestId: id,
          code: "kill_switch",
          message: "Paid upstream is paused. Store hits remain available.",
          fabricated: false,
        };
      }

      const funded = assertCustomerCanFund(account.creditBalance, quote.credits);
      if (!funded.ok) {
        await deps.store.recordUsage({
          accountId: account.id,
          keyId: key.id,
          endpoint: spec.id,
          provider: spec.primaryProviderId,
          credits: 0,
          cogsUsd: 0,
          latencyMs: 0,
          cacheHit: Boolean(fresh),
          status: "error",
          errorCode: "insufficient_credits",
          origin: "UPSTREAM",
          requestId: id,
          storeHit: false,
        });
        return {
          ok: false,
          requestId: id,
          code: "insufficient_credits",
          message: funded.message,
          fabricated: false,
          payment_required: true,
        };
      }

      return (await withLaunchQuota<GatewayResponse>(deps.store, quota, async () => {
      const reserved = await deps.store.reserveCredits({
        accountId: account.id,
        credits: quote.credits,
        requestId: id,
        endpoint: spec.id,
        idempotencyKey: opts.idempotencyKey,
      });
      if (!reserved.ok) {
        return {
          ok: false,
          requestId: id,
          code: "insufficient_credits",
          message:
            "PAYMENT_REQUIRED. Prepaid NORO balance cannot cover this acquisition. The paid provider was not called. NORO does not finance upstream usage.",
          fabricated: false,
          payment_required: true,
        };
      }

      const started = Date.now();
      let routed;
      try {
        routed = await resolveFromStore({
          spec,
          input: opts.input,
          router: deps.router,
          data: deps.store.data,
        });
      } catch (error) {
        await deps.store.refundHold(reserved.hold.id);
        return {
          ok: false,
          requestId: id,
          code: "upstream_failure",
          message: error instanceof Error ? error.message : "acquire_failed",
          fabricated: false,
        };
      }
      const latencyMs = Date.now() - started;

      if (!routed.result.ok) {
        await deps.store.refundHold(reserved.hold.id);
        await deps.store.recordUsage({
          accountId: account.id,
          keyId: key.id,
          endpoint: spec.id,
          provider: routed.providerId,
          credits: 0,
          cogsUsd: 0,
          latencyMs,
          cacheHit: routed.cached,
          status: "error",
          errorCode: routed.result.code,
          origin: routed.origin,
        });
        return {
          ok: false,
          requestId: id,
          code: routed.result.code,
          message: routed.result.message,
          fabricated: false,
        };
      }

      const storeHit =
        routed.origin === "STORE_HIT" || routed.origin === "DERIVED" || routed.origin === "SEARCH";
      const charged = storeHit ? spec.credits : quote.credits;
      if (charged < reserved.hold.credits) {
        await deps.store.grant(account.id, reserved.hold.credits - charged, "reserve_unused");
      }
      await deps.store.settleHold(reserved.hold.id);
      const after = await deps.store.getAccount(account.id);
      const creditBalance = after?.creditBalance ?? reserved.creditBalance;

      await deps.store.touchKey(key.id);
      const flat = flattenNormalized(routed.result);
      const providerCost =
        routed.origin === "REFRESH" || routed.origin === "UPSTREAM" || routed.origin === "BYOK"
          ? routed.result.costUsd
          : 0;
      const margin = buildMarginRecord({
        customerId: account.id,
        noroApiKeyId: key.id,
        requestId: id,
        endpoint: spec.id,
        provider: routed.providerId,
        origin: routed.origin,
        providerUnits: routed.quotaUnits ?? routed.result.quotaUnits ?? 0,
        providerCostUsd: providerCost,
        customerCreditsCharged: charged,
        storeHit,
      });
      await deps.store.recordUsage({
        accountId: account.id,
        keyId: key.id,
        endpoint: spec.id,
        provider: routed.providerId,
        credits: charged,
        cogsUsd: providerCost,
        latencyMs,
        cacheHit: routed.cached,
        status: "ok",
        origin: routed.origin,
        requestId: id,
        providerUnits: margin.providerUnits,
        customerRevenueUsd: margin.customerRevenueUsd,
        grossMarginUsd: margin.grossMarginUsd,
        grossMarginPercent: margin.grossMarginPercent,
        storeHit,
      });
      await deps.store.recordMargin(margin);

      const freshness =
        routed.origin === "REFRESH" || routed.origin === "UPSTREAM"
          ? "live"
          : "fresh";
      const pagination =
        flat.data.nextPageToken != null
          ? {
              nextPageToken: String(flat.data.nextPageToken),
              hasMore: Boolean(flat.data.nextPageToken),
            }
          : null;
      const body: GatewayResponse = {
        ok: true,
        requestId: id,
        capability: spec.id,
        data: flat.data,
        fieldProvenance: flat.fieldProvenance,
        meta: {
          provider: routed.providerId,
          cached: routed.cached,
          creditsCharged: charged,
          creditBalance,
          freshnessSlaSeconds: spec.freshnessSlaSeconds,
          commerciallyRedistributable: spec.commerciallyRedistributable,
          origin: routed.origin,
          source: routed.source,
          fetchedAt: routed.fetchedAt,
          refreshedAt: routed.refreshedAt,
          freshness,
          attribution: routed.attribution,
          credits_used: charged,
          credits_remaining: creditBalance,
          pagination,
          quote: {
            providerCostUsd: providerCost,
            customerCreditsCharged: charged,
            credits: charged,
            grossRevenueEquivalent: margin.customerRevenueUsd,
            estimatedGrossMargin: margin.grossMarginPercent,
            storeHitSavingsUsd: storeHit ? spec.internalCogsUsd.amountUsd : 0,
            providerCallsAvoided: storeHit ? 1 : 0,
            route: storeHit
              ? routed.origin === "DERIVED"
                ? "DERIVED"
                : "STORE_HIT"
              : providerCost > 0
                ? "PAID_UPSTREAM_CUSTOMER_FUNDED"
                : "FREE_SOURCE",
            customerRevenueUsd: margin.customerRevenueUsd,
            grossMarginUsd: margin.grossMarginUsd,
            grossMarginPercent: margin.grossMarginPercent,
            providerUnits: margin.providerUnits,
          },
        },
      };
      if (opts.idempotencyKey) {
        await deps.store.putIdempotentResponse(account.id, opts.idempotencyKey, body as unknown as Record<string, unknown>);
      }
      return body;
      })) ?? allowanceDenied(id);
    },
  };
}

export function createDefaultRouter(providers: DataProvider[]) {
  return new ProviderRouter(providers);
}
