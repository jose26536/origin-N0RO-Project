import type { EngineeringSessionPayload } from "@/lib/engineering";
import type {
  BackendArchitecturePackage,
  BackendModuleSpec,
  ModuleDependencyEdge,
} from "./types";

export function buildBackendArchitecture(input: {
  startupName: string;
  modules: BackendModuleSpec[];
  edges: ModuleDependencyEdge[];
  engineeringSession: EngineeringSessionPayload;
}): BackendArchitecturePackage {
  const patterns =
    input.engineeringSession.softwareArchitecture?.decision?.join(", ") ??
    "Approved software architecture patterns";
  const apiStyle =
    input.engineeringSession.backendArchitecture?.api?.style ??
    input.engineeringSession.backendArchitecture?.api?.primary ??
    "Approved API style";

  const overview = [
    `# Backend Architecture — ${input.startupName}`,
    "",
    "This package describes the backend architecture blueprint only.",
    "It does not contain application code, SQL, Prisma schemas, controllers, services, repositories, or DTOs.",
    "",
    `Software patterns: ${patterns}`,
    `API style (decision only): ${String(apiStyle)}`,
    "",
    `Modules discovered from Domain Model: ${input.modules.length}`,
    `Dependency edges: ${input.edges.length}`,
    "",
    "## Module Boundaries",
    ...input.modules.map(
      (m) =>
        `- **${m.name}** (${m.kind}) — owns ${m.ownedEntities.length} entities; order ${m.implementationOrder}`,
    ),
  ].join("\n");

  const layerDiagramMermaid = [
    "flowchart TB",
    "  IF[Interface Layer]",
    "  APP[Application Layer]",
    "  DOM[Domain Layer]",
    "  INF[Infrastructure Layer]",
    "  SHR[Shared Layer]",
    "  SUP[Support Layer]",
    "  IF --> APP",
    "  APP --> DOM",
    "  APP --> INF",
    "  INF --> DOM",
    "  APP --> SHR",
    "  DOM --> SHR",
    "  SUP --> APP",
  ].join("\n");

  const dependencyGraphMermaid = [
    "flowchart LR",
    ...input.modules.map(
      (m) => `  ${safeId(m.id)}["${escapeLabel(m.name)}"]`,
    ),
    ...input.edges.map(
      (e) =>
        `  ${safeId(e.fromModuleId)} --> ${safeId(e.toModuleId)}`,
    ),
  ].join("\n");

  const communicationFlowMermaid = [
    "sequenceDiagram",
    "  participant Client",
    "  participant Interface",
    "  participant Application",
    "  participant Domain",
    "  participant Infrastructure",
    "  Client->>Interface: Request",
    "  Interface->>Application: Use case / command",
    "  Application->>Domain: Domain policy",
    "  Application->>Infrastructure: Port call",
    "  Infrastructure-->>Application: Result",
    "  Application-->>Interface: Response model",
    "  Interface-->>Client: Response",
  ].join("\n");

  return {
    overview,
    layerDiagramMermaid,
    dependencyGraphMermaid,
    communicationFlowMermaid,
    moduleBoundaries: input.modules.map(
      (m) =>
        `${m.name}: public=${m.publicInterfaces.length}, private=${m.privateInterfaces.length}`,
    ),
    layers: [
      {
        layer: "interface",
        present: true,
        notes: "API / adapter boundary — architecture only",
      },
      {
        layer: "application",
        present: true,
        notes: "Use-case orchestration — no service implementations",
      },
      {
        layer: "domain",
        present: input.modules.some((m) => m.ownedEntities.length > 0),
        notes: "Entities and rules sourced from Domain Model",
      },
      {
        layer: "infrastructure",
        present: input.modules.some((m) => m.kind === "infrastructure"),
        notes: "Ports/adapters declared; no persistence code",
      },
      {
        layer: "shared",
        present: input.modules.some((m) => m.kind === "shared"),
        notes: "Cross-cutting shared module when present in domain",
      },
      {
        layer: "support",
        present: true,
        notes: "Observability/support concerns — blueprint only",
      },
    ],
  };
}

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escapeLabel(label: string): string {
  return label.replace(/"/g, "'");
}
