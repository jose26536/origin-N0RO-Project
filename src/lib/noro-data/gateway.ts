import { randomBytes } from "node:crypto";
import { capabilityByPath } from "./catalog";
import { resolveFromStore } from "./engine";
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

      if (account.creditBalance < spec.credits) {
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
      const routed = await resolveFromStore({
        spec,
        input: opts.input,
        router: deps.router,
        data: deps.store.data,
      });
      const latencyMs = Date.now() - started;

      if (!routed.result.ok) {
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

      const charged = spec.credits;
      let creditBalance = account.creditBalance;
      const debited = await deps.store.debit(
        account.id,
        charged,
        "api_call",
        spec.id,
        id,
      );
      if (!debited.ok) {
        return {
          ok: false,
          requestId: id,
          code: "insufficient_credits",
          message: "Credits changed underfoot; retry.",
          fabricated: false,
        };
      }
      creditBalance = debited.creditBalance;

      await deps.store.touchKey(key.id);
      const flat = flattenNormalized(routed.result);
      await deps.store.recordUsage({
        accountId: account.id,
        keyId: key.id,
        endpoint: spec.id,
        provider: routed.providerId,
        credits: charged,
        cogsUsd: routed.origin === "REFRESH" || routed.origin === "UPSTREAM" ? routed.result.costUsd : 0,
        latencyMs,
        cacheHit: routed.cached,
        status: "ok",
        origin: routed.origin,
      });

      const freshness =
        routed.origin === "REFRESH" || routed.origin === "UPSTREAM"
          ? "live"
          : "fresh";
      return {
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
        },
      };
    },
  };
}

export function createDefaultRouter(providers: DataProvider[]) {
  return new ProviderRouter(providers);
}
