import type {
  BottleneckFinding,
  CapacityEstimates,
  LatencyEstimates,
  PerformanceSignals,
  PerfValidationIssue,
  ScalingOption,
} from "./types";

export function validatePerformanceArchitecture(input: {
  signals: PerformanceSignals;
  capacity: CapacityEstimates;
  latency: LatencyEstimates;
  bottlenecks: BottleneckFinding[];
  cacheOptions: string[];
  queueOptions: string[];
  scalingStrategies: ScalingOption[];
  resilienceControls: string[];
}): PerfValidationIssue[] {
  const issues: PerfValidationIssue[] = [];
  let i = 1;
  const push = (
    type: PerfValidationIssue["type"],
    severity: PerfValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `PSV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  if (input.latency.apiMs >= 120) {
    push(
      "performance_risk",
      "error",
      `Predicted API latency ${input.latency.apiMs}ms exceeds comfortable interactive budget`,
      ["apiMs"],
    );
  } else if (input.latency.apiMs >= 80) {
    push(
      "performance_risk",
      "warning",
      `Predicted API latency ${input.latency.apiMs}ms is elevated for interactive flows`,
      ["apiMs"],
    );
  }

  if (
    input.signals.nfrScalabilityCount > 0 &&
    !input.scalingStrategies.includes("Horizontal Scaling") &&
    !input.scalingStrategies.includes("Auto Scaling")
  ) {
    push(
      "scaling_risk",
      "error",
      "Scalability NFRs present without horizontal/auto scaling strategies",
      input.scalingStrategies,
    );
  }

  if (
    input.signals.prefersMicroservices &&
    !input.resilienceControls.includes("Circuit Breakers")
  ) {
    push(
      "single_point_of_failure",
      "warning",
      "Microservice topology without circuit breakers risks cascading failure",
      ["Circuit Breakers"],
    );
  }

  if (
    input.signals.cacheFromDb === "No Cache" &&
    input.capacity.requestsPerSecond >= 10 &&
    input.cacheOptions.length === 0
  ) {
    push(
      "cache_miss_risk",
      "error",
      "No cache options under non-trivial RPS invites origin saturation",
      [],
    );
  }

  if (
    (input.signals.backgroundJobHint || input.signals.prefersEventDriven) &&
    input.capacity.peakWrites >= 25 &&
    input.queueOptions.length === 0
  ) {
    push(
      "queue_saturation",
      "error",
      "Write-heavy background workload without queue strategy",
      [],
    );
  }

  if (
    input.signals.multiTenantHint &&
    !input.scalingStrategies.includes("Partitioning") &&
    !input.scalingStrategies.includes("Sharding")
  ) {
    push(
      "hot_partition",
      "warning",
      "Multi-tenant demand without partitioning/sharding guidance",
      ["tenancy"],
    );
  }

  if (
    input.signals.listHeavyHint &&
    input.signals.relationshipCount >= 8 &&
    input.signals.apiPagination === "Offset"
  ) {
    push(
      "expensive_query",
      "warning",
      "Offset pagination on relationship-heavy lists risks expensive deep pages",
      ["Offset"],
    );
  }

  if (
    input.bottlenecks.some((b) => b.severity === "critical" || b.severity === "high") &&
    input.signals.securityRiskScore >= 70
  ) {
    push(
      "infrastructure_weakness",
      "warning",
      "High security risk combined with severe performance bottlenecks compounds outage impact",
      ["security", "bottlenecks"],
    );
  }

  return issues;
}
