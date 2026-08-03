import type {
  CacheOption,
  PerformanceSignals,
  QueueOption,
  ScalingOption,
  Slice,
} from "./types";

export function recommendCache(signals: PerformanceSignals): Slice & {
  options: CacheOption[];
  invalidation: string;
  ttlStrategy: string;
} {
  const options: CacheOption[] = [];
  if (signals.cacheFromDb === "Redis" || signals.cacheFromDb === "Valkey") {
    options.push(signals.cacheFromDb === "Valkey" ? "Valkey" : "Redis");
  } else if (signals.cacheFromDb === "Hybrid") {
    options.push("Redis", "API Cache");
  } else if (signals.cacheFromDb !== "No Cache") {
    options.push("Redis");
  } else if (signals.listHeavyHint || signals.nfrPerformanceCount > 0) {
    options.push("Redis", "API Cache");
  }

  if (signals.listHeavyHint || signals.nfrPerformanceCount > 0) {
    options.push("CDN", "Edge Cache", "Browser Cache");
  }
  if (signals.queryCount >= 4 || signals.prefersCqrs) {
    options.push("Query Cache");
  }
  if (signals.listHeavyHint && signals.entityCount >= 8) {
    options.push("Materialized Views");
  }
  if (options.length === 0) options.push("API Cache", "Browser Cache");

  const unique = [...new Set(options)];
  return {
    primary: unique.slice(0, 3).join(" + "),
    options: unique,
    alternatives: ["No cache", "CDN only", "Redis only"],
    invalidation: signals.prefersEventDriven
      ? "Event-driven invalidation on write commands"
      : "Write-through invalidation on mutating use cases",
    ttlStrategy: signals.realtimeHint
      ? "Short TTL (15–60s) for feed/realtime-adjacent reads"
      : "Tiered TTL (minutes for lists, hours for reference data)",
    rationale:
      "Cache stack follows Database Architect cache choice plus list/search/CDN demand",
  };
}

export function recommendQueues(signals: PerformanceSignals): Slice & {
  options: QueueOption[];
  retryPolicy: string;
  deadLetter: string;
} {
  const options: QueueOption[] = [];
  if (signals.prefersEventDriven && signals.prefersMicroservices) {
    options.push("Kafka", "Background Workers");
  } else if (signals.backendJobs.toLowerCase().includes("temporal")) {
    options.push("Temporal", "Background Workers");
  } else if (signals.backendJobs.toLowerCase().includes("bull")) {
    options.push("BullMQ", "Redis Queue");
  } else if (signals.backgroundJobHint || signals.eventCount >= 3) {
    options.push("BullMQ", "Background Workers");
  } else {
    options.push("Redis Queue", "Background Workers");
  }
  if (signals.prefersEventDriven && !options.includes("Kafka")) {
    options.push("RabbitMQ");
  }

  const unique = [...new Set(options)];
  return {
    primary: unique.slice(0, 2).join(" + "),
    options: unique,
    alternatives: ["Kafka", "RabbitMQ", "Temporal", "BullMQ"],
    retryPolicy: "Exponential backoff with jitter; capped attempts per job type",
    deadLetter: "Dead-letter queue after max retries with operator replay path",
    rationale:
      "Queue choice follows event-driven/microservice posture and backend job hints",
  };
}

export function recommendScaling(signals: PerformanceSignals): Slice & {
  strategies: ScalingOption[];
} {
  const strategies: ScalingOption[] = ["Vertical Scaling"];
  if (
    signals.prefersMicroservices ||
    signals.nfrScalabilityCount > 0 ||
    signals.multiTenantHint
  ) {
    strategies.push("Horizontal Scaling", "Auto Scaling");
  }
  if (signals.listHeavyHint || signals.queryCount >= 4) {
    strategies.push("Read Replicas");
  }
  if (signals.entityCount >= 12 || signals.multiTenantHint) {
    strategies.push("Partitioning");
  }
  if (signals.prefersMicroservices && signals.boundedContextCount >= 4) {
    strategies.push("Sharding");
  }
  if (signals.geoHint) {
    strategies.push("Multi Region", "Geo Replication");
  }
  const unique = [...new Set(strategies)];
  return {
    primary: unique.slice(0, 3).join(" + "),
    strategies: unique,
    alternatives: [
      "Vertical only",
      "Read replicas only",
      "Multi-region active-active",
    ],
    rationale:
      "Scaling strategies track NFR scale language, tenancy, and software topology",
  };
}

export function recommendResilience(signals: PerformanceSignals): Slice & {
  controls: string[];
} {
  const controls = ["Timeouts", "Retries", "Failover"];
  if (signals.prefersMicroservices) {
    controls.push("Circuit Breakers", "Bulkheads", "Redundancy");
  } else {
    controls.push("Redundancy", "Recovery");
  }
  if (signals.nfrScalabilityCount > 0 || signals.geoHint) {
    controls.push("Chaos Readiness");
  }
  return {
    primary: controls.slice(0, 4).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["Best-effort retries only", "Active-active multi-region"],
    rationale:
      "Resilience controls deepen with distributed topology and scale NFRs",
  };
}

export function buildPerfTradeoffs(signals: PerformanceSignals) {
  return [
    {
      topic: "Caching depth",
      benefit: "Lower origin latency and DB load",
      cost: "Invalidation complexity and stale-read risk",
    },
    {
      topic: signals.prefersMicroservices
        ? "Horizontal scale"
        : "Vertical scale",
      benefit: signals.prefersMicroservices
        ? "Elasticity across services"
        : "Simpler ops for early growth",
      cost: signals.prefersMicroservices
        ? "Coordination and fan-out overhead"
        : "Harder ceiling without redesign",
    },
  ];
}

export function buildPerfMigrationPath(signals: PerformanceSignals): string[] {
  return [
    "Freeze performance/scalability decisions after approval before load-test sprints",
    "Instrument API/DB/cache latency SLOs aligned to predicted envelopes",
    `Introduce cache strategy (${signals.cacheFromDb}) before optimizing code paths`,
    "Add queue backpressure and DLQ before write-heavy launches",
    "Validate horizontal/replica strategy with capacity report assumptions",
  ];
}

export function buildScaleMigrationPath(): string[] {
  return [
    "Approve scalability decision before capacity upgrades",
    "Establish autoscaling signals from RPS and queue depth",
    "Add read replicas before sharding unless tenancy forces partition keys",
    "Defer multi-region until geo NFRs are explicit and approved",
  ];
}
