import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import {
  buildPerfMigrationPath,
  buildPerfTradeoffs,
  buildScaleMigrationPath,
  recommendCache,
  recommendQueues,
  recommendResilience,
  recommendScaling,
} from "./recommend";
import { analyzePerformanceSignals } from "./signals";
import {
  detectBottlenecks,
  estimateCapacity,
  estimateCost,
  estimateLatency,
} from "./simulate";
import type {
  PerformanceArchitectureDecision,
  ScalabilityArchitectureDecision,
} from "./types";
import { validatePerformanceArchitecture } from "./validate";

export function buildPerformanceScalabilityDecisions(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  apiArchitecture: ApiArchitectureDecision;
  securityArchitecture: SecurityArchitectureDecision;
  previousPerformance: PerformanceArchitectureDecision | null;
  previousScalability: ScalabilityArchitectureDecision | null;
}): {
  performance: PerformanceArchitectureDecision;
  scalability: ScalabilityArchitectureDecision;
} {
  for (const [label, status] of [
    ["Software Architect", input.softwareArchitecture.status],
    ["Backend Architect", input.backendArchitecture.status],
    ["Database Architect", input.databaseArchitecture.status],
    ["API Architect", input.apiArchitecture.status],
    ["Security Architect", input.securityArchitecture.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(
        `Performance & Scalability Architect requires an approved ${label} decision.`,
      );
    }
  }

  const createdAt = new Date().toISOString();
  const signals = analyzePerformanceSignals(input);
  const capacity = estimateCapacity(signals);
  const latency = estimateLatency(signals);
  const bottlenecks = detectBottlenecks(signals, capacity, latency);
  const cost = estimateCost(signals, capacity);
  const cache = recommendCache(signals);
  const queues = recommendQueues(signals);
  const scaling = recommendScaling(signals);
  const resilience = recommendResilience(signals);
  const tradeoffs = buildPerfTradeoffs(signals);

  const architectureValidation = validatePerformanceArchitecture({
    signals,
    capacity,
    latency,
    bottlenecks,
    cacheOptions: cache.options,
    queueOptions: queues.options,
    scalingStrategies: scaling.strategies,
    resilienceControls: resilience.controls,
  });

  const riskScore = clamp(
    15 +
      architectureValidation.filter((v) => v.severity === "error").length * 16 +
      architectureValidation.filter((v) => v.severity === "warning").length * 6 +
      bottlenecks.filter((b) => b.severity === "critical").length * 12 +
      bottlenecks.filter((b) => b.severity === "high").length * 8 +
      Math.min(20, Math.round(capacity.requestsPerSecond / 5)) +
      (signals.prefersMicroservices ? 5 : 0),
  );

  const confidence = clamp(
    78 +
      signals.nfrPerformanceCount * 4 +
      signals.nfrScalabilityCount * 4 -
      architectureValidation.filter((v) => v.severity === "error").length * 12 -
      (signals.entityCount === 0 ? 20 : 0),
  );

  const dependencies = [
    `software-architecture:${input.softwareArchitecture.id}`,
    `backend-architecture:${input.backendArchitecture.id}`,
    `database-architecture:${input.databaseArchitecture.id}`,
    `api-architecture:${input.apiArchitecture.id}`,
    `security-architecture:${input.securityArchitecture.id}`,
    `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
    `requirements:${input.requirements.id}@v${input.requirements.version}`,
    `use-cases:${input.useCases.id}@v${input.useCases.version}`,
  ];

  const sources = [
    { kind: "software_architecture" as const, ref: input.softwareArchitecture.id },
    { kind: "backend_architecture" as const, ref: input.backendArchitecture.id },
    { kind: "database_architecture" as const, ref: input.databaseArchitecture.id },
    { kind: "api_architecture" as const, ref: input.apiArchitecture.id },
    { kind: "security_architecture" as const, ref: input.securityArchitecture.id },
    {
      kind: "domain_model" as const,
      ref: `${input.domainModel.id}@v${input.domainModel.version}`,
    },
    { kind: "session" as const, ref: input.sessionId },
  ];

  const evidence = [
    `Upstream: SA=${signals.softwarePatterns.join("+")}, BE=${signals.backendFramework}, DB=${signals.database}, API=${signals.apiStyle}`,
    capacity.summary,
    latency.summary,
    cost.summary,
    `Bottlenecks: ${bottlenecks
      .slice(0, 3)
      .map((b) => b.area)
      .join(", ")}`,
  ];

  const groundedDomainObjects = [
    ...(input.domainModel.entities ?? []).slice(0, 40).map((e) => e.id),
    ...signals.relatedContexts.map((c) => `context:${c}`),
  ];

  const perfDecision = `${cache.primary} · API ${latency.apiMs}ms · ${capacity.requestsPerSecond} RPS`;
  const scaleDecision = `${scaling.primary} · ${queues.primary} · ${capacity.dailyUsers} daily users`;

  const performance: PerformanceArchitectureDecision = {
    id: input.previousPerformance?.id ?? `PERF-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "performance",
    status: "draft",
    capacity,
    latency,
    bottlenecks,
    cache,
    cost,
    resilience,
    decision: perfDecision,
    rationale: [
      capacity.summary,
      latency.summary,
      cache.rationale,
      resilience.rationale,
    ].join(" "),
    alternatives: cache.alternatives,
    tradeoffs,
    risks: [
      ...architectureValidation.map((v) => v.summary),
      ...bottlenecks.map((b) => b.summary),
    ],
    confidence,
    riskScore,
    evidence,
    dependencies,
    reviewNotes: [
      "Treat capacity/latency numbers as planning simulations, not SLAs",
      "Re-run after Software/Backend/Database/API/Security changes",
      ...architectureValidation
        .filter((v) => v.severity === "warning")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
    migrationPath: buildPerfMigrationPath(signals),
    groundedDomainObjects,
    relatedRequirements: signals.relatedRequirements.slice(0, 80),
    relatedUseCases: signals.relatedUseCases.slice(0, 80),
    relatedContexts: signals.relatedContexts,
    signals,
    architectureValidation,
    sources,
    comments: input.previousPerformance?.comments ?? [],
    history: [
      ...(input.previousPerformance?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previousPerformance ? "regenerated" : "created",
        note: input.previousPerformance
          ? `Regenerated Performance Architecture (${perfDecision})`
          : `Created Performance Architecture (${perfDecision})`,
        createdAt,
      },
    ],
    version: input.previousPerformance
      ? input.previousPerformance.version + 1
      : 1,
    createdAt: input.previousPerformance?.createdAt ?? createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    supersedes: input.previousPerformance?.id ?? null,
  };

  const scalability: ScalabilityArchitectureDecision = {
    id: input.previousScalability?.id ?? `SCALE-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "scalability",
    status: "draft",
    capacity: {
      dailyUsers: capacity.dailyUsers,
      monthlyUsers: capacity.monthlyUsers,
      concurrentUsers: capacity.concurrentUsers,
      peakRequests: capacity.peakRequests,
      peakWrites: capacity.peakWrites,
      peakReads: capacity.peakReads,
      requestsPerSecond: capacity.requestsPerSecond,
      transactionsPerSecond: capacity.transactionsPerSecond,
      storageGrowthGbPerMonth: capacity.storageGrowthGbPerMonth,
      bandwidthGrowthGbPerMonth: capacity.bandwidthGrowthGbPerMonth,
      summary: capacity.summary,
    },
    queues,
    scaling,
    bottlenecks,
    cost,
    decision: scaleDecision,
    rationale: [capacity.summary, scaling.rationale, queues.rationale].join(" "),
    alternatives: scaling.alternatives,
    tradeoffs,
    risks: [
      ...architectureValidation
        .filter((v) =>
          /scaling|queue|partition|infrastructure/i.test(v.type),
        )
        .map((v) => v.summary),
      ...bottlenecks
        .filter((b) =>
          ["queue", "storage", "cpu", "network"].includes(b.area),
        )
        .map((b) => b.summary),
    ],
    confidence,
    riskScore,
    evidence,
    dependencies,
    reviewNotes: [
      "Pair with Performance Architect latency/cache report before approval",
      ...architectureValidation
        .filter((v) => v.type === "scaling_risk" || v.type === "hot_partition")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
    migrationPath: buildScaleMigrationPath(),
    groundedDomainObjects,
    relatedRequirements: signals.relatedRequirements.slice(0, 80),
    relatedUseCases: signals.relatedUseCases.slice(0, 80),
    relatedContexts: signals.relatedContexts,
    signals,
    architectureValidation,
    sources,
    comments: input.previousScalability?.comments ?? [],
    history: [
      ...(input.previousScalability?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previousScalability ? "regenerated" : "created",
        note: input.previousScalability
          ? `Regenerated Scalability Architecture (${scaleDecision})`
          : `Created Scalability Architecture (${scaleDecision})`,
        createdAt,
      },
    ],
    version: input.previousScalability
      ? input.previousScalability.version + 1
      : 1,
    createdAt: input.previousScalability?.createdAt ?? createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    supersedes: input.previousScalability?.id ?? null,
  };

  return { performance, scalability };
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export * from "./types";
export { analyzePerformanceSignals } from "./signals";
export {
  estimateCapacity,
  estimateLatency,
  detectBottlenecks,
  estimateCost,
} from "./simulate";
export { validatePerformanceArchitecture } from "./validate";
