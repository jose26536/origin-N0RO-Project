import type {
  BottleneckFinding,
  CapacityEstimates,
  CostProjection,
  LatencyEstimates,
  PerformanceSignals,
} from "./types";

/** Deterministic capacity model from approved domain/NFR signals. */
export function estimateCapacity(signals: PerformanceSignals): CapacityEstimates & {
  summary: string;
  assumptions: string[];
} {
  const baseUsers = 200 + signals.useCaseCount * 80 + signals.entityCount * 40;
  const scaleBoost =
    1 +
    signals.nfrScalabilityCount * 0.35 +
    (signals.prefersMicroservices ? 0.5 : 0) +
    (signals.multiTenantHint ? 0.4 : 0) +
    (signals.geoHint ? 0.6 : 0);
  const dailyUsers = Math.round(baseUsers * scaleBoost);
  const monthlyUsers = dailyUsers * 22;
  const concurrentUsers = Math.max(
    5,
    Math.round(dailyUsers * (0.02 + (signals.realtimeHint ? 0.03 : 0))),
  );
  const readRatio = signals.listHeavyHint || signals.queryCount >= signals.commandCount
    ? 0.78
    : 0.62;
  const peakRequests = Math.round(concurrentUsers * (4 + signals.useCaseCount * 0.4));
  const peakReads = Math.round(peakRequests * readRatio);
  const peakWrites = Math.max(1, peakRequests - peakReads);
  const requestsPerSecond = Math.max(1, Math.round(peakRequests / 12));
  const transactionsPerSecond = Math.max(
    1,
    Math.round(peakWrites / 15 + signals.commandCount * 0.5),
  );
  const storageGrowthGbPerMonth = Math.max(
    1,
    Math.round(
      signals.entityCount * 0.4 +
        signals.eventCount * 0.2 +
        (signals.aiHint ? 8 : 0) +
        (signals.listHeavyHint ? 3 : 1),
    ),
  );
  const bandwidthGrowthGbPerMonth = Math.max(
    2,
    Math.round(
      requestsPerSecond * 0.8 +
        (signals.realtimeHint ? 12 : 2) +
        (signals.aiHint ? 10 : 0),
    ),
  );

  return {
    dailyUsers,
    monthlyUsers,
    concurrentUsers,
    peakRequests,
    peakWrites,
    peakReads,
    requestsPerSecond,
    transactionsPerSecond,
    storageGrowthGbPerMonth,
    bandwidthGrowthGbPerMonth,
    summary: `~${dailyUsers} daily users · ${requestsPerSecond} peak RPS · ${storageGrowthGbPerMonth} GB/mo storage growth`,
    assumptions: [
      "User base derived from use-case/entity volume and scalability NFRs",
      "Peak concurrency modeled as a fraction of daily users (higher with realtime)",
      "Read/write split follows query vs command and list-heavy language",
      "Storage/bandwidth growth are planning estimates, not measured telemetry",
    ],
  };
}

export function estimateLatency(signals: PerformanceSignals): LatencyEstimates & {
  summary: string;
} {
  const dbBase =
    signals.database === "SQLite"
      ? 8
      : signals.database === "DynamoDB" || signals.database === "ScyllaDB"
        ? 18
        : 22;
  const databaseMs =
    dbBase +
    Math.min(40, signals.relationshipCount * 2) +
    (signals.listHeavyHint ? 8 : 0);
  const cacheMs =
    signals.cacheFromDb === "No Cache" ? 0 : signals.cacheFromDb === "Hybrid" ? 4 : 2;
  const apiMs =
    18 +
    Math.round(databaseMs * (signals.cacheFromDb === "No Cache" ? 0.7 : 0.35)) +
    (signals.apiStyle.includes("gRPC") ? -4 : 0) +
    (signals.apiStyle.includes("GraphQL") ? 6 : 0);
  const queueMs = signals.backgroundJobHint || signals.prefersEventDriven ? 35 : 12;
  const realtimeMs = signals.realtimeHint ? 40 : 0;
  const coldStartMs = signals.prefersMicroservices ? 180 : 40;
  const aiInferenceMs = signals.aiHint ? 420 : 0;

  return {
    apiMs: clampMs(apiMs),
    databaseMs: clampMs(databaseMs),
    cacheMs: clampMs(cacheMs),
    queueMs: clampMs(queueMs),
    realtimeMs: clampMs(realtimeMs),
    coldStartMs: clampMs(coldStartMs),
    aiInferenceMs: clampMs(aiInferenceMs),
    summary: `API ~${clampMs(apiMs)}ms · DB ~${clampMs(databaseMs)}ms · cache ~${clampMs(cacheMs)}ms`,
  };
}

export function detectBottlenecks(
  signals: PerformanceSignals,
  capacity: CapacityEstimates,
  latency: LatencyEstimates,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];
  let i = 1;
  const push = (
    area: BottleneckFinding["area"],
    severity: BottleneckFinding["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    findings.push({
      id: `BN-${String(i).padStart(3, "0")}`,
      area,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  if (latency.databaseMs >= 35 || capacity.peakReads >= 80) {
    push(
      "database",
      latency.databaseMs >= 50 ? "high" : "medium",
      "Database read path is a likely bottleneck under peak list/query load",
      [signals.database],
    );
  }
  if (signals.cacheFromDb === "No Cache" && capacity.requestsPerSecond >= 8) {
    push(
      "cache",
      "high",
      "Missing cache layer under non-trivial RPS elevates origin load",
      ["No Cache"],
    );
  }
  if (signals.backgroundJobHint && capacity.peakWrites >= 20) {
    push(
      "queue",
      "medium",
      "Write bursts with background jobs risk queue saturation without backpressure",
      [signals.backendJobs],
    );
  }
  if (signals.prefersMicroservices && capacity.concurrentUsers >= 40) {
    push(
      "cpu",
      "medium",
      "Microservice fan-out can amplify CPU under concurrent user spikes",
      ["Microservices"],
    );
  }
  if (signals.listHeavyHint && signals.relationshipCount >= 6) {
    push(
      "memory",
      "medium",
      "Dense relationship graphs on list endpoints risk memory pressure in serializers",
      [],
    );
  }
  if (signals.realtimeHint) {
    push(
      "network",
      "medium",
      "Realtime channels increase sustained network and connection pressure",
      [signals.backendRealtime],
    );
  }
  if (capacity.storageGrowthGbPerMonth >= 20) {
    push(
      "storage",
      "medium",
      "Projected storage growth may outpace single-node disk planning",
      [`${capacity.storageGrowthGbPerMonth}GB/mo`],
    );
  }
  if (signals.aiHint) {
    push(
      "ai",
      "high",
      "AI inference latency/cost can dominate p95 under concurrent inference",
      ["ai"],
    );
  }
  if (findings.length === 0) {
    push(
      "database",
      "low",
      "No severe bottlenecks predicted; re-evaluate after first load test",
      [],
    );
  }
  return findings;
}

export function estimateCost(
  signals: PerformanceSignals,
  capacity: CapacityEstimates,
): CostProjection & { summary: string } {
  const infrastructure =
    40 +
    capacity.requestsPerSecond * 2 +
    (signals.prefersMicroservices ? 60 : 20) +
    (signals.geoHint ? 80 : 0);
  const database =
    25 +
    capacity.storageGrowthGbPerMonth * 1.5 +
    (signals.database === "CockroachDB" || signals.database === "DynamoDB"
      ? 40
      : 10);
  const cache =
    signals.cacheFromDb === "No Cache"
      ? 0
      : 15 + Math.round(capacity.requestsPerSecond * 0.8);
  const bandwidth = capacity.bandwidthGrowthGbPerMonth * 0.12 * 10;
  const ai = signals.aiHint ? 50 + capacity.concurrentUsers * 1.2 : 0;
  const queue =
    signals.backgroundJobHint || signals.prefersEventDriven
      ? 18 + capacity.peakWrites * 0.3
      : 5;
  const storage = capacity.storageGrowthGbPerMonth * 0.25 * 12;
  const monthlyTotal = Math.round(
    infrastructure + database + cache + bandwidth + ai + queue + storage,
  );

  return {
    infrastructure: Math.round(infrastructure),
    database: Math.round(database),
    cache: Math.round(cache),
    bandwidth: Math.round(bandwidth),
    ai: Math.round(ai),
    queue: Math.round(queue),
    storage: Math.round(storage),
    monthlyTotal,
    currency: "USD",
    summary: `~$${monthlyTotal}/mo planning envelope (not a vendor quote)`,
  };
}

function clampMs(n: number) {
  return Math.max(0, Math.min(5000, Math.round(n)));
}
