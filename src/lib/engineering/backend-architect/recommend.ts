import type {
  AiServiceOption,
  ApiStyle,
  AuthStrategy,
  AuthzModel,
  BackendRecommendationSlice,
  BackendSignals,
  JobSystem,
  RealtimeOption,
  StorageOption,
} from "./types";

export function recommendApi(signals: BackendSignals): BackendRecommendationSlice & {
  style: ApiStyle;
} {
  let style: ApiStyle = "REST";
  let rationale =
    "REST fits resource-oriented use cases and keeps client integration simple";
  const alternatives: string[] = [];

  if (signals.queryCount >= 6 && signals.commandCount >= 4) {
    style = "GraphQL";
    rationale =
      "High query diversity relative to commands favors a flexible GraphQL query surface";
    alternatives.push("REST", "Hybrid");
  } else if (signals.prefersMicroservices && signals.eventCount >= 6) {
    style = "Hybrid";
    rationale =
      "Microservices plus rich events favor REST/gRPC at edges with async event integration";
    alternatives.push("gRPC", "REST");
  } else if (
    signals.prefersMicroservices &&
    signals.nfrPerformanceCount >= 2
  ) {
    style = "gRPC";
    rationale =
      "Service-to-service performance pressure favors gRPC between internal contexts";
    alternatives.push("REST", "Hybrid");
  } else {
    alternatives.push("Hybrid", "GraphQL");
  }

  return { primary: style, style, alternatives, rationale };
}

export function recommendAuth(signals: BackendSignals): BackendRecommendationSlice & {
  strategies: AuthStrategy[];
} {
  const strategies: AuthStrategy[] = [];
  if (signals.authRequirementCount > 0 || signals.nfrSecurityCount > 0) {
    strategies.push("JWT");
  }
  if (/oauth|social|sso/i.test(signals.relatedRequirements.join(" ")) || signals.authRequirementCount >= 2) {
    strategies.push("OAuth");
  }
  if (signals.prefersMicroservices || signals.multiTenantHint) {
    strategies.push("M2M");
  }
  if (signals.entityCount <= 8 && !signals.prefersMicroservices) {
    if (!strategies.includes("Session")) strategies.push("Session");
  }
  if (strategies.length === 0) strategies.push("JWT");

  // Magic link / API keys as situational alternatives
  const alternatives: string[] = ["Magic Link", "API Keys"];
  return {
    primary: strategies.join(" + "),
    strategies,
    alternatives,
    rationale: signals.prefersMicroservices
      ? "Distributed contexts need bearer tokens for users and M2M credentials between services"
      : "User-facing flows are covered by JWT/session patterns grounded in auth requirements",
  };
}

export function recommendAuthz(signals: BackendSignals): BackendRecommendationSlice & {
  models: AuthzModel[];
} {
  const models: AuthzModel[] = ["RBAC", "Permissions"];
  if (signals.multiTenantHint) {
    models.push("Organization Roles", "Multi Tenant");
  }
  if (signals.businessRuleCount >= 10 || signals.nfrSecurityCount >= 2) {
    models.push("ABAC");
  }
  return {
    primary: models.join(" + "),
    models: [...new Set(models)],
    alternatives: ["ABAC", "Organization Roles"],
    rationale: signals.multiTenantHint
      ? "Tenant and organization language in requirements implies org-scoped roles"
      : "RBAC with explicit permissions matches actor/use-case boundaries",
  };
}

export function recommendValidation(
  signals: BackendSignals,
): BackendRecommendationSlice {
  return {
    primary: "Schema-validated DTOs + OpenAPI",
    alternatives: ["Manual DTO guards", "Contract-first OpenAPI only"],
    rationale: `With ${signals.commandCount} commands and ${signals.useCaseCount} use cases, request schemas should be explicit, documented, and mapped to typed DTOs with centralized exception mapping`,
  };
}

export function recommendJobs(signals: BackendSignals): BackendRecommendationSlice & {
  systems: JobSystem[];
} {
  const systems: JobSystem[] = [];
  if (signals.prefersEventDriven && signals.eventCount >= 8) {
    systems.push("Kafka", "Workers");
  } else if (signals.prefersMicroservices && signals.backgroundJobHint) {
    systems.push("RabbitMQ", "Workers");
  } else if (signals.backgroundJobHint || signals.aiRequirementCount > 0) {
    systems.push("BullMQ", "Cron");
  } else {
    systems.push("Cron");
  }
  if (signals.useCaseCount >= 20 && signals.prefersEventDriven) {
    systems.push("Temporal");
  }
  return {
    primary: systems.join(" + "),
    systems: [...new Set(systems)],
    alternatives: ["Redis Queue", "Temporal", "BullMQ"],
    rationale: signals.backgroundJobHint
      ? "Async/job language in requirements needs durable workers beyond request/response"
      : "Minimal cron coverage until async demand appears in use cases",
  };
}

export function recommendStorage(
  signals: BackendSignals,
): BackendRecommendationSlice & { options: StorageOption[] } {
  if (signals.fileRequirementCount === 0) {
    return {
      primary: "Local",
      options: ["Local"],
      alternatives: ["S3", "R2"],
      rationale: "No file/upload requirements detected — keep storage local until needed",
    };
  }
  const options: StorageOption[] =
    signals.nfrScalabilityCount > 0 || signals.prefersMicroservices
      ? ["S3", "CDN"]
      : ["R2", "CDN"];
  return {
    primary: options.join(" + "),
    options,
    alternatives: ["Supabase Storage", "Local"],
    rationale: "File-oriented requirements need object storage plus CDN delivery",
  };
}

export function recommendRealtime(
  signals: BackendSignals,
): BackendRecommendationSlice & { options: RealtimeOption[] } {
  if (signals.realtimeRequirementCount === 0) {
    return {
      primary: "Polling",
      options: ["Polling"],
      alternatives: ["SSE", "WebSocket"],
      rationale: "No realtime requirements detected — polling remains sufficient",
    };
  }
  if (signals.realtimeRequirementCount >= 3 || signals.eventCount >= 8) {
    return {
      primary: "Hybrid",
      options: ["Hybrid", "WebSocket", "SSE"],
      alternatives: ["WebSocket", "SSE"],
      rationale: "Multiple live surfaces favor WebSocket for bidirectional and SSE for one-way streams",
    };
  }
  return {
    primary: "SSE",
    options: ["SSE"],
    alternatives: ["WebSocket", "Polling"],
    rationale: "Light notification/live needs fit SSE with lower operational cost than sockets",
  };
}

export function recommendAi(
  signals: BackendSignals,
): BackendRecommendationSlice & { options: AiServiceOption[] } {
  if (signals.aiRequirementCount === 0) {
    return {
      primary: "External provider",
      options: ["External provider"],
      alternatives: ["Internal module"],
      rationale: "No AI requirements — keep provider integration optional and external",
    };
  }
  const options: AiServiceOption[] = signals.prefersMicroservices
    ? ["Separate inference service", "Queue inference", "Streaming inference"]
    : ["Internal module", "External provider", "Streaming inference"];
  return {
    primary: options.join(" + "),
    options,
    alternatives: ["Queue inference", "Separate inference service"],
    rationale: "AI-tagged use cases need isolated inference paths and streaming where UX requires it",
  };
}

export function recommendSecurity(signals: BackendSignals): BackendRecommendationSlice & {
  controls: string[];
} {
  const controls = [
    "Rate limit",
    "Helmet",
    "Encryption",
    "Secrets",
    "CORS",
    "Audit logs",
  ];
  if (signals.fileRequirementCount > 0) controls.push("Signed URLs");
  if (!signals.prefersMicroservices) controls.push("CSRF");
  if (signals.authRequirementCount > 0 || signals.prefersMicroservices) {
    controls.push("Replay protection");
  }
  if (signals.nfrSecurityCount === 0 && signals.authRequirementCount === 0) {
    // still baseline
  }
  return {
    primary: controls.slice(0, 5).join(", "),
    controls,
    alternatives: ["WAF edge controls", "mTLS mesh"],
    rationale: "Security controls follow auth/file/realtime demand without inventing unrelated tooling",
  };
}

export function buildMigrationPath(
  framework: string,
  signals: BackendSignals,
): string[] {
  return [
    `Adopt ${framework} only after Software Architecture decision remains approved`,
    "Map bounded contexts to modules (or services) before adding adapters",
    signals.prefersDddStyle
      ? "Place domain/application layers inside hexagonal or clean boundaries"
      : "Keep domain rules out of transport handlers",
    "Publish OpenAPI (or proto) contracts from validated DTO/schemas",
    signals.backgroundJobHint
      ? "Introduce background workers for async use cases next"
      : "Defer job infrastructure until async requirements appear",
  ];
}

export function buildProsCons(framework: string): {
  pros: string[];
  cons: string[];
} {
  const map: Record<string, { pros: string[]; cons: string[] }> = {
    NestJS: {
      pros: [
        "Strong modular DI aligns with DDD/CQRS software decisions",
        "Mature testing and OpenAPI tooling",
      ],
      cons: [
        "Heavier than minimal Node frameworks",
        "Requires discipline to avoid framework leakage into domain",
      ],
    },
    FastAPI: {
      pros: [
        "Excellent docs/OpenAPI and strong async performance",
        "Fast iteration for API-centric products",
      ],
      cons: [
        "DDD module conventions are less opinionated",
        "Enterprise packaging patterns vary by team",
      ],
    },
    "Go Fiber": {
      pros: ["Top-tier concurrency and memory profile", "Simple deployable binaries"],
      cons: [
        "Smaller batteries-included ecosystem than JVM/.NET",
        "DDD/CQRS structure is mostly team-defined",
      ],
    },
    "ASP.NET Core": {
      pros: [
        "Enterprise-ready with strong performance",
        "Solid CQRS/DDD community patterns",
      ],
      cons: ["Steeper ecosystem learning for mixed stacks", "Heavier local toolchain"],
    },
    "Spring Boot": {
      pros: [
        "Best-in-class microservice and enterprise ecosystem",
        "Deep testing and integration libraries",
      ],
      cons: ["Higher memory and cold-start cost", "Ceremony can overfit small domains"],
    },
    Laravel: {
      pros: ["Outstanding DX and plugin ecosystem", "Rapid delivery for CRUD-heavy domains"],
      cons: [
        "Weaker fit for microservice-first software decisions",
        "Concurrency ceiling lower than Go/Java/.NET",
      ],
    },
    Express: {
      pros: ["Maximum flexibility and hiring pool", "Tiny runtime footprint"],
      cons: [
        "Weak built-in DDD/CQRS structure",
        "Maintainability depends entirely on team conventions",
      ],
    },
  };
  return map[framework] ?? { pros: [], cons: [] };
}
