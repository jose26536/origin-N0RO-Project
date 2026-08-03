import type { EngineeringSessionPayload } from "@/lib/engineering";
import type {
  ApiArchitecturePackage,
  ApiResourceSpec,
  EventInterfaceSpec,
  PaginationRecommendation,
  SecuritySurfaceSpec,
  VersioningStrategySpec,
} from "./types";

export function buildApiArchitecture(input: {
  startupName: string;
  resources: ApiResourceSpec[];
  events: EventInterfaceSpec[];
  engineeringSession: EngineeringSessionPayload;
}): ApiArchitecturePackage {
  const api = input.engineeringSession.apiArchitecture;
  const style = api?.apiStyle ?? "REST";
  const decision =
    api?.decision ?? "Approved API architecture decision";

  const overview = [
    `# API Architecture — ${input.startupName}`,
    "",
    "This package describes the API architecture blueprint only.",
    "It does not contain endpoints, controllers, DTOs, OpenAPI documents, GraphQL schemas, or implementation code.",
    "",
    `API style (decision only): ${style}`,
    `Engineering decision: ${decision}`,
    `Resources discovered: ${input.resources.length}`,
    `Event interfaces: ${input.events.length}`,
  ].join("\n");

  const resourceGraphMermaid = [
    "flowchart LR",
    ...input.resources.map(
      (r) => `  ${safe(r.id)}["${escape(r.name)}"]`,
    ),
    ...groupEdges(input.resources).map(
      ([from, to]) => `  ${safe(from)} --> ${safe(to)}`,
    ),
  ].join("\n");

  const commandFlowMermaid = [
    "sequenceDiagram",
    "  participant Consumer",
    "  participant API",
    "  participant Application",
    "  participant Domain",
    "  Consumer->>API: Command intent",
    "  API->>Application: Architectural operation",
    "  Application->>Domain: Domain policy",
    "  Domain-->>Application: Result",
    "  Application-->>API: Output contract",
    "  API-->>Consumer: Response contract",
  ].join("\n");

  const queryFlowMermaid = [
    "sequenceDiagram",
    "  participant Consumer",
    "  participant API",
    "  participant ReadModel",
    "  Consumer->>API: Query intent",
    "  API->>ReadModel: Architectural read",
    "  ReadModel-->>API: Projection contract",
    "  API-->>Consumer: Output contract",
  ].join("\n");

  const consumerFlowMermaid = [
    "flowchart TB",
    "  Pub[Event Publisher Interface]",
    "  Bus[Event Channel Architecture]",
    "  Sub[Subscription Interface]",
    "  Notif[Notification Interface]",
    "  Pub --> Bus",
    "  Bus --> Sub",
    "  Bus --> Notif",
  ].join("\n");

  const integrationDiagramMermaid = [
    "flowchart LR",
    "  Backend[Backend Package]",
    "  Database[Database Package]",
    "  API[API Package]",
    "  Consumers[API Consumers]",
    "  Backend --> API",
    "  Database --> API",
    "  API --> Consumers",
  ].join("\n");

  const dependencyGraphMermaid = [
    "flowchart TB",
    ...input.resources.map((r) => {
      const ctx = safe(`CTX_${r.ownerContextId}`);
      return `  ${ctx}["${escape(r.ownerContextName)}"] --> ${safe(r.id)}["${escape(r.name)}"]`;
    }),
  ].join("\n");

  return {
    overview,
    resourceGraphMermaid,
    commandFlowMermaid,
    queryFlowMermaid,
    consumerFlowMermaid,
    integrationDiagramMermaid,
    dependencyGraphMermaid,
    pagination: buildPagination(api?.pagination?.strategy),
    versioning: buildVersioning(api?.versioning?.strategy),
    security: buildSecurity(input.engineeringSession),
  };
}

function buildPagination(
  strategy: string | undefined,
): PaginationRecommendation {
  const normalized = (strategy ?? "").toLowerCase();
  let primary: PaginationRecommendation["primary"] = "cursor";
  if (normalized.includes("offset")) primary = "offset";
  else if (normalized.includes("keyset")) primary = "keyset";
  else if (normalized.includes("infinite") || normalized.includes("stream")) {
    primary = "streaming";
  } else if (normalized.includes("cursor")) primary = "cursor";

  const alternatives = (
    ["cursor", "offset", "keyset", "streaming"] as const
  ).filter((a) => a !== primary);

  const rationale =
    primary === "cursor"
      ? "Cursor pagination suits evolving collections and stable traversal without page drift."
      : primary === "keyset"
        ? "Keyset pagination provides efficient ordered traversal for large datasets."
        : primary === "offset"
          ? "Offset pagination is simple for small/stable collections and admin listings."
          : "Streaming suits continuous feeds and large export-style reads.";

  return { primary, alternatives: [...alternatives], rationale };
}

function buildVersioning(
  strategy: string | undefined,
): VersioningStrategySpec {
  const policy =
    strategy ??
    "URI Versioning with explicit compatibility windows";
  return {
    policy: `API Version Policy: ${policy}`,
    compatibilityRules: [
      "Additive changes preferred within a major version",
      "Breaking contract changes require a new major version",
      "Consumers must declare accepted version explicitly",
    ],
    deprecationStrategy:
      "Announce deprecation, provide overlap window, then retire prior major version",
    evolutionStrategy:
      "Evolve via additive contracts and parallel major versions — no silent breaking changes",
  };
}

function buildSecurity(
  engineering: EngineeringSessionPayload,
): SecuritySurfaceSpec {
  const backend = engineering.backendArchitecture;
  const api = engineering.apiArchitecture;
  const authStrategies =
    backend?.authentication?.strategies?.map(String) ??
    ["Approved authentication strategies"];
  const authz =
    backend?.authorization?.models?.map(String).join(", ") ??
    "Approved authorization models";
  const controls = [
    ...(api?.security?.controls ?? []),
    ...(backend?.security?.controls ?? []),
  ];

  return {
    authenticationFlow: `Authentication flow grounded in: ${authStrategies.join(", ")}`,
    authorizationSurface: `Authorization surface: ${authz}`,
    scopes: deriveScopes(engineering),
    permissions: derivePermissions(engineering),
    rateLimitingStrategy:
      "Rate limit by consumer identity and operation class (read vs write vs bulk)",
    apiProtection: controls.length
      ? controls
      : [
          "Transport protection",
          "Input validation contracts",
          "Abuse detection hooks",
        ],
  };
}

function deriveScopes(engineering: EngineeringSessionPayload): string[] {
  const contexts =
    engineering.apiArchitecture?.relatedContexts ??
    engineering.backendArchitecture?.relatedContexts ??
    [];
  if (contexts.length) {
    return contexts.map((c) => `scope:${c.toLowerCase().replace(/\s+/g, "_")}`);
  }
  return ["scope:read", "scope:write", "scope:admin"];
}

function derivePermissions(engineering: EngineeringSessionPayload): string[] {
  const useCases =
    engineering.apiArchitecture?.relatedUseCases ??
    engineering.backendArchitecture?.relatedUseCases ??
    [];
  if (useCases.length) {
    return useCases.slice(0, 20).map((uc) => `perm:${uc}`);
  }
  return ["perm:resource.read", "perm:resource.write"];
}

function groupEdges(resources: ApiResourceSpec[]): Array<[string, string]> {
  const byContext = new Map<string, ApiResourceSpec[]>();
  for (const r of resources) {
    const list = byContext.get(r.ownerContextId) ?? [];
    list.push(r);
    byContext.set(r.ownerContextId, list);
  }
  const edges: Array<[string, string]> = [];
  for (const list of byContext.values()) {
    for (let i = 0; i < list.length - 1; i++) {
      edges.push([list[i]!.id, list[i + 1]!.id]);
    }
  }
  return edges;
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
