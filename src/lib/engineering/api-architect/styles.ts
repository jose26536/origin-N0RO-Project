import type {
  ApiSignals,
  ApiStyleChoice,
  ApiStyleCriterion,
  ApiStyleScorecard,
} from "./types";

const BASE: Record<ApiStyleChoice, Record<ApiStyleCriterion, number>> = {
  REST: {
    resourceFit: 92,
    queryFlexibility: 70,
    realtimeFit: 45,
    serviceToService: 78,
    cachingEase: 90,
    tooling: 94,
    clientComplexity: 88,
    evolutionSafety: 80,
    performance: 82,
    opsSimplicity: 90,
  },
  GraphQL: {
    resourceFit: 72,
    queryFlexibility: 96,
    realtimeFit: 70,
    serviceToService: 60,
    cachingEase: 55,
    tooling: 84,
    clientComplexity: 68,
    evolutionSafety: 74,
    performance: 76,
    opsSimplicity: 70,
  },
  gRPC: {
    resourceFit: 60,
    queryFlexibility: 58,
    realtimeFit: 62,
    serviceToService: 96,
    cachingEase: 50,
    tooling: 78,
    clientComplexity: 62,
    evolutionSafety: 72,
    performance: 94,
    opsSimplicity: 68,
  },
  "WebSocket APIs": {
    resourceFit: 50,
    queryFlexibility: 48,
    realtimeFit: 96,
    serviceToService: 55,
    cachingEase: 35,
    tooling: 70,
    clientComplexity: 60,
    evolutionSafety: 58,
    performance: 80,
    opsSimplicity: 62,
  },
  "Hybrid REST + GraphQL": {
    resourceFit: 86,
    queryFlexibility: 92,
    realtimeFit: 58,
    serviceToService: 72,
    cachingEase: 74,
    tooling: 86,
    clientComplexity: 64,
    evolutionSafety: 76,
    performance: 78,
    opsSimplicity: 66,
  },
  "Hybrid REST + gRPC": {
    resourceFit: 84,
    queryFlexibility: 66,
    realtimeFit: 55,
    serviceToService: 94,
    cachingEase: 78,
    tooling: 82,
    clientComplexity: 70,
    evolutionSafety: 78,
    performance: 90,
    opsSimplicity: 72,
  },
};

const KEYS = Object.keys(BASE.REST) as ApiStyleCriterion[];

export function scoreApiStyles(signals: ApiSignals): ApiStyleScorecard[] {
  const weights = weightsFor(signals);
  return (Object.keys(BASE) as ApiStyleChoice[])
    .map((style) => {
      const criteria = { ...BASE[style] };
      adjust(style, criteria, signals);
      let weighted = 0;
      let sum = 0;
      for (const key of KEYS) {
        weighted += criteria[key] * weights[key];
        sum += weights[key];
      }
      // Align gently with backend architect API preference
      let total = Math.round(weighted / sum);
      if (signals.backendApiStyle === "REST" && style.includes("REST")) total += 3;
      if (signals.backendApiStyle === "GraphQL" && style.includes("GraphQL"))
        total += 4;
      if (signals.backendApiStyle === "gRPC" && style.includes("gRPC")) total += 4;
      if (signals.backendApiStyle === "Hybrid" && style.startsWith("Hybrid"))
        total += 3;
      return {
        style,
        total: clamp(total),
        criteria,
        summary: `${style} ranked for ${top(criteria).join(", ")} given ${signals.softwarePatterns.join(" + ") || "baseline"}`,
      };
    })
    .sort((a, b) => b.total - a.total || a.style.localeCompare(b.style));
}

function weightsFor(s: ApiSignals): Record<ApiStyleCriterion, number> {
  const w: Record<ApiStyleCriterion, number> = {
    resourceFit: 1,
    queryFlexibility: 1,
    realtimeFit: 0.8,
    serviceToService: 1,
    cachingEase: 0.8,
    tooling: 0.9,
    clientComplexity: 0.9,
    evolutionSafety: 1,
    performance: 1,
    opsSimplicity: 0.9,
  };
  if (s.queryCount >= 6) w.queryFlexibility += 0.8;
  if (s.realtimeRequirementCount > 0) w.realtimeFit += 1;
  if (s.prefersMicroservices) w.serviceToService += 0.8;
  if (s.listHeavyHint || s.searchRequirementCount > 0) w.cachingEase += 0.4;
  if (s.entityCount <= 6) w.opsSimplicity += 0.4;
  return w;
}

function adjust(
  style: ApiStyleChoice,
  c: Record<ApiStyleCriterion, number>,
  s: ApiSignals,
) {
  if (s.realtimeRequirementCount >= 1 && style === "WebSocket APIs") {
    bump(c, "realtimeFit", 6 + Math.min(6, s.realtimeRequirementCount * 2));
  }
  if (
    /websocket|sse|stream|realtime/i.test(s.backendRealtime) &&
    style === "WebSocket APIs"
  ) {
    bump(c, "realtimeFit", 8);
    bump(c, "opsSimplicity", 4);
  }
  if (
    /websocket|sse|stream|realtime/i.test(s.backendRealtime) &&
    style === "REST"
  ) {
    bump(c, "realtimeFit", -6);
  }
  if (s.prefersMicroservices && style === "Hybrid REST + gRPC") {
    bump(c, "serviceToService", 6);
  }
  if (s.queryCount >= 8 && style.includes("GraphQL")) {
    bump(c, "queryFlexibility", 6);
  }
  if (s.relationshipCount >= 10 && style === "GraphQL") {
    bump(c, "queryFlexibility", 4);
    bump(c, "cachingEase", -4);
  }
  if (s.entityCount <= 5 && style === "REST") {
    bump(c, "opsSimplicity", 5);
  }
  if (!s.prefersMicroservices && style === "gRPC") {
    bump(c, "opsSimplicity", -8);
  }
}

function bump(c: Record<ApiStyleCriterion, number>, k: ApiStyleCriterion, d: number) {
  c[k] = clamp(c[k] + d);
}

function top(c: Record<ApiStyleCriterion, number>) {
  return (Object.entries(c) as [ApiStyleCriterion, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}
