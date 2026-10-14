import { PRICING_POLICY } from "./pricing";
import { youtubeCredentialPresent } from "./secrets";
import { buildSourceRegistry, metaStatus } from "./source-registry";
import type { EconomicsSnapshot } from "./economics";
import type { UsageEvent } from "./types";
import { continuousWatchlist } from "./continuous";

/** Account-scoped in-app alert feed only. Re-reading never sends a notification. */
export function intelligenceAlerts(accountId: string, now = Date.now()) {
  return continuousWatchlist(accountId, now).flatMap(entity => entity.verifiedSignals
    .filter(signal => signal.freshness.ageSeconds <= 7 * 86400)
    .map(signal => ({ id: `alert:${signal.id}`, entityId: entity.entityId, kind: signal.kind,
      channel: "in_app", deliveredExternally: false, signal, message: signal.explanation.whatHappened,
      action: signal.action })));
}

export type OperatorAlert = {
  kind:
    | "negative_margin_request"
    | "provider_cost_spike"
    | "quota_exhaustion"
    | "credential_failure"
    | "source_outage"
    | "unexpected_cache_miss";
  level: "info" | "warn" | "critical";
  message: string;
  source?: string;
};

export function operatorAlerts(opts: {
  usage: UsageEvent[];
  economics: EconomicsSnapshot;
  env?: NodeJS.ProcessEnv;
}): OperatorAlert[] {
  const alerts: OperatorAlert[] = [];
  const env = opts.env ?? process.env;
  const ok = opts.usage.filter((e) => e.status === "ok");
  const err = opts.usage.filter((e) => e.status === "error");

  const negative = ok.filter((e) => {
    const revenue = e.credits * PRICING_POLICY.creditValueUsd;
    return revenue + 1e-12 < e.cogsUsd;
  });
  if (negative.length > 0) {
    alerts.push({
      kind: "negative_margin_request",
      level: "critical",
      message: `${negative.length} settled request(s) had provider cost above credit revenue equivalent.`,
    });
  }

  const fetchCosts = opts.usage.filter((e) => e.cogsUsd > 0).map((e) => e.cogsUsd);
  if (fetchCosts.length >= 3) {
    const mean = fetchCosts.reduce((s, n) => s + n, 0) / fetchCosts.length;
    const spike = fetchCosts.filter((n) => n > mean * 5 + 0.01);
    if (spike.length > 0) {
      alerts.push({
        kind: "provider_cost_spike",
        level: "warn",
        message: `${spike.length} request(s) exceeded 5× mean recorded provider cost.`,
      });
    }
  }

  const quota = err.filter((e) => e.errorCode === "provider_quota_exceeded");
  if (quota.length > 0) {
    alerts.push({
      kind: "quota_exhaustion",
      level: "critical",
      message: `${quota.length} provider quota error(s).`,
      source: quota[0]?.provider,
    });
  }

  const creds = err.filter(
    (e) =>
      e.errorCode === "invalid_credential" ||
      e.errorCode === "provider_unconfigured" ||
      e.errorCode === "credential_blocked",
  );
  if (creds.length > 0) {
    alerts.push({
      kind: "credential_failure",
      level: "warn",
      message: `${creds.length} credential failure(s).`,
      source: creds[0]?.provider,
    });
  }

  if (!youtubeCredentialPresent(env)) {
    alerts.push({
      kind: "credential_failure",
      level: "info",
      message: "YOUTUBE_API_KEY is not set. YouTube stays CREDENTIAL_BLOCKED.",
      source: "youtube",
    });
  }

  const registry = buildSourceRegistry(env);
  for (const row of registry.filter((r) => r.availability === "CREDENTIAL_BLOCKED" && r.authMode === "noro_owned_key")) {
    alerts.push({
      kind: "source_outage",
      level: "info",
      message: `${row.source}/${row.endpoint} is CREDENTIAL_BLOCKED.`,
      source: row.source,
    });
  }

  const meta = metaStatus();
  if (meta.facebook !== "LIVE") {
    alerts.push({
      kind: "source_outage",
      level: "info",
      message: `Meta family is not LIVE (${meta.facebook}/${meta.instagram}/${meta.threads}).`,
      source: "meta",
    });
  }

  const served = opts.economics.provider_requests + opts.economics.store_hits;
  if (served >= 20 && opts.economics.cache_hit_ratio < 0.2) {
    alerts.push({
      kind: "unexpected_cache_miss",
      level: "warn",
      message: `Store hit ratio ${opts.economics.cache_hit_ratio.toFixed(2)} is below 0.20 on ${served} store events.`,
    });
  }

  return alerts;
}
