import type {
  ApiSignals,
  ApiStyleChoice,
  PaginationStrategy,
  Slice,
  VersioningStrategy,
} from "./types";

export function recommendVersioningForStyle(
  style: ApiStyleChoice,
  signals: ApiSignals,
): Slice & { strategy: VersioningStrategy } {
  if (style.includes("GraphQL")) {
    return {
      strategy: "Date-based Versioning",
      primary: "Date-based Versioning",
      alternatives: ["Header Versioning", "URI Versioning"],
      rationale:
        "GraphQL often evolves schema continuously; dated capability flags reduce hard URI breaks",
    };
  }
  if (style.includes("gRPC")) {
    return {
      strategy: "Media Type Versioning",
      primary: "Media Type Versioning",
      alternatives: ["Header Versioning", "URI Versioning"],
      rationale:
        "Protobuf package/media evolution pairs well with content-type oriented version signals",
    };
  }
  if (signals.prefersMicroservices && signals.boundedContextCount >= 5) {
    return {
      strategy: "Header Versioning",
      primary: "Header Versioning",
      alternatives: [
        "URI Versioning",
        "Media Type Versioning",
        "Date-based Versioning",
      ],
      rationale:
        "Many internal service contracts benefit from header versioning without proliferating URI trees",
    };
  }
  return {
    strategy: "URI Versioning",
    primary: "URI Versioning",
    alternatives: [
      "Header Versioning",
      "Media Type Versioning",
      "Date-based Versioning",
    ],
    rationale:
      "URI versioning is explicit for public REST surfaces and easy for clients to reason about",
  };
}

export function recommendResources(signals: ApiSignals): Slice & {
  practices: string[];
} {
  const practices = [
    "Resource naming",
    "Idempotency",
    "Filtering",
    "Sorting",
    "Pagination",
  ];
  if (signals.relationshipCount >= 6) practices.push("Nested resources");
  if (signals.bulkHint) practices.push("Bulk operations");
  if (signals.searchRequirementCount > 0) practices.push("Search");
  return {
    primary: practices.slice(0, 5).join(", "),
    practices: [...new Set(practices)],
    alternatives: ["Flat resources only", "RPC-style actions"],
    rationale:
      "Resource practices follow entity relationships, list/search demand, and bulk use-case language",
  };
}

export function recommendPagination(
  signals: ApiSignals,
): Slice & { strategy: PaginationStrategy } {
  if (signals.entityCount >= 12 || signals.listHeavyHint) {
    return {
      strategy: "Cursor",
      primary: "Cursor",
      alternatives: ["Keyset", "Offset", "Infinite Scroll APIs"],
      rationale:
        "List-heavy or larger domains need stable cursors under concurrent writes",
    };
  }
  if (signals.prefersCqrs && signals.queryCount >= 6) {
    return {
      strategy: "Keyset",
      primary: "Keyset",
      alternatives: ["Cursor", "Offset"],
      rationale:
        "CQRS read models with ordered keys fit keyset pagination for scale",
    };
  }
  if (signals.realtimeRequirementCount > 0 && signals.listHeavyHint) {
    return {
      strategy: "Infinite Scroll APIs",
      primary: "Infinite Scroll APIs",
      alternatives: ["Cursor", "Offset"],
      rationale:
        "Feed/live list UX pairs with infinite-scroll oriented APIs on cursors",
    };
  }
  return {
    strategy: "Offset",
    primary: "Offset",
    alternatives: ["Cursor", "Keyset"],
    rationale: "Smaller domains can start with offset pagination and upgrade later",
  };
}

export function recommendResponses(): Slice & { standards: string[] } {
  const standards = [
    "Success responses",
    "Error responses",
    "Validation errors",
    "Problem Details (RFC 9457)",
    "Metadata",
  ];
  return {
    primary: "RFC 9457 Problem Details + consistent envelope metadata",
    standards,
    alternatives: ["Custom error objects only", "HATEOAS links"],
    rationale:
      "Standard problem details keep clients interoperable; HATEOAS remains optional",
  };
}

export function recommendSecurity(signals: ApiSignals): Slice & {
  controls: string[];
} {
  const controls = ["Rate Limiting", "Replay Protection"];
  for (const s of signals.backendAuthStrategies) {
    if (s === "JWT") controls.push("JWT");
    if (s === "OAuth") controls.push("OAuth2");
    if (s === "API Keys") controls.push("API Keys");
    if (s === "M2M") controls.push("Signed Requests");
  }
  if (!controls.includes("JWT") && signals.authRequirementCount > 0) {
    controls.push("JWT");
  }
  if (signals.webhookHint) controls.push("Request Signing");
  return {
    primary: [...new Set(controls)].slice(0, 4).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["mTLS", "IP allowlists"],
    rationale:
      "API security mirrors approved backend auth strategies plus transport abuse controls",
  };
}

export function recommendPerformance(signals: ApiSignals): Slice & {
  tactics: string[];
} {
  const tactics = ["Compression", "Caching", "HTTP/2"];
  if (signals.listHeavyHint) tactics.push("ETags", "Conditional Requests");
  if (signals.realtimeRequirementCount > 0 || signals.prefersEventDriven) {
    tactics.push("Streaming", "Chunked Responses");
  }
  tactics.push("HTTP/3 readiness");
  return {
    primary: tactics.slice(0, 4).join(", "),
    tactics: [...new Set(tactics)],
    alternatives: ["Edge cache only", "No conditional requests"],
    rationale:
      "Performance tactics follow list/search/realtime demand without premature protocol complexity",
  };
}

export function recommendDocumentation(style: ApiStyleChoice): Slice & {
  formats: string[];
} {
  const formats = ["OpenAPI"];
  if (style.includes("GraphQL")) formats.push("GraphQL Schema Docs");
  if (style.includes("WebSocket") || style.includes("gRPC")) {
    formats.push("AsyncAPI");
  }
  return {
    primary: formats.join(" + "),
    formats: [...new Set(formats)],
    alternatives: ["OpenAPI only", "AsyncAPI only"],
    rationale: "Documentation format tracks the selected API style(s)",
  };
}

export function recommendEvents(signals: ApiSignals): Slice & {
  channels: string[];
} {
  const channels: string[] = [];
  if (signals.webhookHint) channels.push("Webhooks");
  if (signals.realtimeRequirementCount > 0) {
    if (/websocket/i.test(signals.backendRealtime)) channels.push("WebSockets");
    else channels.push("SSE");
  }
  if (signals.prefersEventDriven) {
    channels.push("Event Bus");
    if (signals.prefersMicroservices && signals.eventCount >= 8) {
      channels.push("Kafka-style Events");
    }
  }
  if (channels.length === 0) channels.push("Webhooks");
  return {
    primary: channels.join(" + "),
    channels: [...new Set(channels)],
    alternatives: ["SSE", "WebSockets", "Event Bus"],
    rationale:
      "Event API channels follow realtime requirements and event-driven software decisions",
  };
}

export function buildTradeoffs(style: ApiStyleChoice) {
  const map: Record<
    string,
    { topic: string; benefit: string; cost: string }
  > = {
    REST: {
      topic: "Resource uniformity",
      benefit: "Caches and tooling are mature",
      cost: "Flexible nested queries can become chatty",
    },
    GraphQL: {
      topic: "Client-driven queries",
      benefit: "Reduces over/under fetch for complex reads",
      cost: "Caching and authorization complexity rise",
    },
    gRPC: {
      topic: "Binary contracts",
      benefit: "Excellent service-to-service performance",
      cost: "Browser and public API ergonomics are weaker",
    },
    "WebSocket APIs": {
      topic: "Persistent channels",
      benefit: "Low-latency bidirectional updates",
      cost: "Harder to scale and reason about than request/response",
    },
    "Hybrid REST + GraphQL": {
      topic: "Split read surfaces",
      benefit: "REST for commands/resources, GraphQL for rich reads",
      cost: "Two contract surfaces to govern",
    },
    "Hybrid REST + gRPC": {
      topic: "Edge vs internal",
      benefit: "REST externally, gRPC between contexts",
      cost: "Dual stack operational burden",
    },
  };
  return [map[style] ?? map.REST];
}

export function buildMigrationPath(style: ApiStyleChoice): string[] {
  return [
    "Freeze API style recommendation after approval before specialist implementation sprints",
    `Adopt ${style} as the governing contract style for new surfaces`,
    "Introduce versioning strategy on all public routes before first breaking change",
    "Align pagination and error standards across bounded contexts",
    "Publish documentation format recommendations (OpenAPI/AsyncAPI/GraphQL docs) without generating artifacts yet",
  ];
}
