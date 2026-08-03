import type {
  BackendFramework,
  BackendSignals,
  CriterionKey,
  FrameworkScorecard,
} from "./types";

/** Baseline criterion scores (0–100). Adjusted by signals — never a fixed winner. */
const BASE: Record<BackendFramework, Record<CriterionKey, number>> = {
  NestJS: {
    developerExperience: 82,
    performance: 72,
    concurrency: 70,
    scalability: 78,
    memoryUsage: 68,
    coldStart: 62,
    community: 88,
    hiring: 84,
    maintainability: 80,
    dddCompatibility: 90,
    cqrsCompatibility: 88,
    eventDrivenCompatibility: 86,
    microserviceReadiness: 84,
    testingEcosystem: 86,
    documentation: 84,
    learningCurve: 70,
    enterpriseReadiness: 80,
    pluginEcosystem: 88,
    deploymentSimplicity: 78,
  },
  FastAPI: {
    developerExperience: 90,
    performance: 86,
    concurrency: 84,
    scalability: 80,
    memoryUsage: 78,
    coldStart: 80,
    community: 86,
    hiring: 78,
    maintainability: 76,
    dddCompatibility: 70,
    cqrsCompatibility: 72,
    eventDrivenCompatibility: 74,
    microserviceReadiness: 78,
    testingEcosystem: 80,
    documentation: 92,
    learningCurve: 88,
    enterpriseReadiness: 68,
    pluginEcosystem: 80,
    deploymentSimplicity: 86,
  },
  "Go Fiber": {
    developerExperience: 72,
    performance: 94,
    concurrency: 96,
    scalability: 90,
    memoryUsage: 92,
    coldStart: 90,
    community: 70,
    hiring: 72,
    maintainability: 74,
    dddCompatibility: 66,
    cqrsCompatibility: 68,
    eventDrivenCompatibility: 76,
    microserviceReadiness: 88,
    testingEcosystem: 72,
    documentation: 70,
    learningCurve: 62,
    enterpriseReadiness: 72,
    pluginEcosystem: 66,
    deploymentSimplicity: 84,
  },
  "ASP.NET Core": {
    developerExperience: 78,
    performance: 88,
    concurrency: 86,
    scalability: 88,
    memoryUsage: 80,
    coldStart: 70,
    community: 82,
    hiring: 80,
    maintainability: 84,
    dddCompatibility: 86,
    cqrsCompatibility: 84,
    eventDrivenCompatibility: 80,
    microserviceReadiness: 86,
    testingEcosystem: 86,
    documentation: 88,
    learningCurve: 68,
    enterpriseReadiness: 94,
    pluginEcosystem: 84,
    deploymentSimplicity: 74,
  },
  "Spring Boot": {
    developerExperience: 74,
    performance: 80,
    concurrency: 82,
    scalability: 90,
    memoryUsage: 64,
    coldStart: 55,
    community: 90,
    hiring: 88,
    maintainability: 82,
    dddCompatibility: 88,
    cqrsCompatibility: 82,
    eventDrivenCompatibility: 84,
    microserviceReadiness: 92,
    testingEcosystem: 88,
    documentation: 86,
    learningCurve: 58,
    enterpriseReadiness: 96,
    pluginEcosystem: 90,
    deploymentSimplicity: 70,
  },
  Laravel: {
    developerExperience: 92,
    performance: 68,
    concurrency: 62,
    scalability: 70,
    memoryUsage: 70,
    coldStart: 72,
    community: 88,
    hiring: 86,
    maintainability: 80,
    dddCompatibility: 72,
    cqrsCompatibility: 66,
    eventDrivenCompatibility: 68,
    microserviceReadiness: 64,
    testingEcosystem: 82,
    documentation: 90,
    learningCurve: 90,
    enterpriseReadiness: 72,
    pluginEcosystem: 92,
    deploymentSimplicity: 88,
  },
  Express: {
    developerExperience: 88,
    performance: 74,
    concurrency: 70,
    scalability: 72,
    memoryUsage: 76,
    coldStart: 86,
    community: 94,
    hiring: 92,
    maintainability: 62,
    dddCompatibility: 55,
    cqrsCompatibility: 58,
    eventDrivenCompatibility: 66,
    microserviceReadiness: 70,
    testingEcosystem: 78,
    documentation: 80,
    learningCurve: 94,
    enterpriseReadiness: 58,
    pluginEcosystem: 96,
    deploymentSimplicity: 90,
  },
};

const CRITERIA = Object.keys(BASE.NestJS) as CriterionKey[];

export function scoreFrameworks(signals: BackendSignals): FrameworkScorecard[] {
  const weights = criterionWeights(signals);

  return (Object.keys(BASE) as BackendFramework[])
    .map((framework) => {
      const criteria = { ...BASE[framework] };
      applySignalAdjustments(framework, criteria, signals);
      let weighted = 0;
      let weightSum = 0;
      for (const key of CRITERIA) {
        const w = weights[key];
        weighted += criteria[key] * w;
        weightSum += w;
      }
      const total = Math.round(weighted / weightSum);
      return {
        framework,
        total: clamp(total),
        criteria,
        summary: summarize(framework, criteria, signals),
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total || a.framework.localeCompare(b.framework),
    );
}

function criterionWeights(
  signals: BackendSignals,
): Record<CriterionKey, number> {
  const w: Record<CriterionKey, number> = {
    developerExperience: 1,
    performance: 1,
    concurrency: 1,
    scalability: 1,
    memoryUsage: 0.8,
    coldStart: 0.7,
    community: 0.9,
    hiring: 0.9,
    maintainability: 1.1,
    dddCompatibility: 1,
    cqrsCompatibility: 1,
    eventDrivenCompatibility: 1,
    microserviceReadiness: 1,
    testingEcosystem: 1,
    documentation: 0.8,
    learningCurve: 0.9,
    enterpriseReadiness: 1,
    pluginEcosystem: 0.8,
    deploymentSimplicity: 0.9,
  };

  if (signals.prefersDddStyle) w.dddCompatibility += 0.8;
  if (signals.prefersCqrs) w.cqrsCompatibility += 0.8;
  if (signals.prefersEventDriven) w.eventDrivenCompatibility += 0.8;
  if (signals.prefersMicroservices) w.microserviceReadiness += 1;
  if (signals.nfrPerformanceCount > 0) {
    w.performance += 0.8;
    w.concurrency += 0.5;
  }
  if (signals.nfrScalabilityCount > 0) w.scalability += 0.8;
  if (signals.nfrSecurityCount > 0) w.enterpriseReadiness += 0.5;
  if (signals.entityCount <= 8 && signals.boundedContextCount <= 3) {
    w.developerExperience += 0.5;
    w.learningCurve += 0.4;
    w.deploymentSimplicity += 0.4;
  }
  if (signals.boundedContextCount >= 6) {
    w.microserviceReadiness += 0.5;
    w.maintainability += 0.3;
  }
  return w;
}

function applySignalAdjustments(
  framework: BackendFramework,
  criteria: Record<CriterionKey, number>,
  signals: BackendSignals,
) {
  if (signals.prefersDddStyle) {
    bump(criteria, "dddCompatibility", frameworkBoost(framework, "ddd"));
  }
  if (signals.prefersCqrs) {
    bump(criteria, "cqrsCompatibility", frameworkBoost(framework, "cqrs"));
  }
  if (signals.prefersEventDriven) {
    bump(
      criteria,
      "eventDrivenCompatibility",
      frameworkBoost(framework, "events"),
    );
  }
  if (signals.prefersMicroservices) {
    bump(
      criteria,
      "microserviceReadiness",
      frameworkBoost(framework, "services"),
    );
  }
  if (signals.nfrPerformanceCount >= 2) {
    bump(criteria, "performance", frameworkBoost(framework, "perf"));
  }
  if (signals.entityCount <= 6 && signals.useCaseCount <= 8) {
    // Prefer lighter stacks for small domains
    if (framework === "Express" || framework === "FastAPI" || framework === "Laravel") {
      bump(criteria, "developerExperience", 6);
      bump(criteria, "deploymentSimplicity", 4);
    }
    if (framework === "Spring Boot" || framework === "ASP.NET Core") {
      bump(criteria, "learningCurve", -8);
      bump(criteria, "deploymentSimplicity", -4);
    }
  }
  if (signals.boundedContextCount >= 6 && signals.nfrScalabilityCount >= 1) {
    if (framework === "Express" || framework === "Laravel") {
      bump(criteria, "scalability", -8);
      bump(criteria, "microserviceReadiness", -6);
    }
  }
}

function frameworkBoost(
  framework: BackendFramework,
  facet: "ddd" | "cqrs" | "events" | "services" | "perf",
): number {
  const table: Record<typeof facet, Partial<Record<BackendFramework, number>>> =
    {
      ddd: {
        NestJS: 8,
        "ASP.NET Core": 6,
        "Spring Boot": 7,
        FastAPI: 2,
        Express: -6,
        Laravel: 1,
        "Go Fiber": 0,
      },
      cqrs: {
        NestJS: 7,
        "ASP.NET Core": 6,
        "Spring Boot": 5,
        FastAPI: 2,
        Express: -4,
        Laravel: -2,
        "Go Fiber": 1,
      },
      events: {
        NestJS: 6,
        "Spring Boot": 6,
        "Go Fiber": 5,
        FastAPI: 3,
        "ASP.NET Core": 4,
        Express: 1,
        Laravel: 0,
      },
      services: {
        "Spring Boot": 8,
        NestJS: 6,
        "Go Fiber": 7,
        "ASP.NET Core": 6,
        FastAPI: 4,
        Express: 1,
        Laravel: -4,
      },
      perf: {
        "Go Fiber": 10,
        FastAPI: 6,
        "ASP.NET Core": 5,
        NestJS: 2,
        "Spring Boot": 3,
        Express: 1,
        Laravel: -4,
      },
    };
  return table[facet][framework] ?? 0;
}

function bump(
  criteria: Record<CriterionKey, number>,
  key: CriterionKey,
  delta: number,
) {
  criteria[key] = clamp(criteria[key] + delta);
}

function summarize(
  framework: BackendFramework,
  criteria: Record<CriterionKey, number>,
  signals: BackendSignals,
): string {
  const strengths = (Object.entries(criteria) as [CriterionKey, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
  return `${framework} ranked for ${strengths.join(", ")} given ${signals.softwarePatterns.join(" + ") || "baseline"} software architecture`;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
