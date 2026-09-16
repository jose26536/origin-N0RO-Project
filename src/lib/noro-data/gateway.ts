import { randomBytes } from "node:crypto";
import { canonicalKeyFor } from "./canonical";
import { capabilityByPath } from "./catalog";
import { assertEconomicallySafe, quoteCapability } from "./cost-safety";
import { resolveFromStore } from "./engine";
import { PRICING_POLICY } from "./pricing";
import { flattenNormalized, ProviderRouter } from "./router";
import type { NoroDataStore } from "./store";
import type { DataProvider, GatewayResponse } from "./types";

export type GatewayDeps = {
  store: NoroDataStore;
  router: ProviderRouter;
};

function requestId() {
  return `req_${randomBytes(8).toString("hex")}`;
}

export function createGateway(deps: GatewayDeps) {
  return {
    async handle(opts: {
      apiKey?: string;
      sessionAccountId?: string;
      category: string;
      action: string;
      input: Record<string, unknown>;
      idempotencyKey?: string;
    }): Promise<GatewayResponse> {
      const id = requestId();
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

      const peekable = !["content.search", "search.multi", "social.search", "sim.paid"].includes(
        spec.id,
      );
      const fresh = peekable
        ? await deps.store.data.getFresh(canonicalKeyFor(spec.id, opts.input))
        : undefined;
      const estimatedCost =
        spec.id === "sim.paid"
          ? Number(opts.input.forceCostUsd ?? spec.internalCogsUsd.amountUsd)
          : fresh
            ? 0
            : spec.internalCogsUsd.amountUsd;
      const quote = quoteCapability(spec, Number.isFinite(estimatedCost) ? estimatedCost : spec.internalCogsUsd.amountUsd);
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
            "Credits are exhausted. Top up with a prepaid TEST pack in the console (live Stripe keys are refused).",
          fabricated: false,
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
      const grossRevenueEquivalent = charged * PRICING_POLICY.creditValueUsd;
      const grossMargin =
        grossRevenueEquivalent <= 0
          ? null
          : (grossRevenueEquivalent - providerCost) / grossRevenueEquivalent;
      const storeHitSavingsUsd = storeHit ? spec.internalCogsUsd.amountUsd : 0;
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
      });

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
            grossRevenueEquivalent,
            estimatedGrossMargin: grossMargin ?? quote.estimatedGrossMargin,
            storeHitSavingsUsd,
            providerCallsAvoided: storeHit ? 1 : 0,
          },
        },
      };
      if (opts.idempotencyKey) {
        await deps.store.putIdempotentResponse(account.id, opts.idempotencyKey, body as unknown as Record<string, unknown>);
      }
      return body;
    },
  };
}

export function createDefaultRouter(providers: DataProvider[]) {
  return new ProviderRouter(providers);
}
