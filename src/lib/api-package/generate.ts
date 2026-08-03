import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { discoverApiResources } from "./discover";
import { buildApiArchitecture } from "./architecture";
import { validateApiPackage } from "./validation";
import { computeApiReadiness } from "./readiness";
import { buildApiRoadmap } from "./roadmap";
import type { ApiPackageInputs, ApiPackagePayload } from "./types";

const BANNED = [
  /openapi\.(json|ya?ml)/i,
  /swagger\.(json|ya?ml)/i,
  /@Controller/i,
  /class\s+\w+Controller/i,
  /class\s+\w+Dto/i,
  /interface\s+\w+Dto/i,
  /type\s+Query\s*=/i,
  /type\s+Mutation\s*=/i,
  /app\.(get|post|put|patch|delete)\s*\(/i,
  /router\.(get|post|put|patch|delete)\s*\(/i,
  /createRouter/i,
  /graphql\s*\{/i,
];

export type GenerateApiPackageResult = {
  package: Omit<
    ApiPackagePayload,
    | "id"
    | "version"
    | "status"
    | "history"
    | "comments"
    | "createdAt"
    | "updatedAt"
    | "approvedAt"
    | "supersedes"
    | "exports"
  >;
  uagErrors: string[];
  uagWarnings: string[];
};

/**
 * Build the API Architecture Package.
 * Every file artifact is created exclusively via createArtifactsViaUag().
 */
export function generateApiPackage(
  input: ApiPackageInputs,
): GenerateApiPackageResult {
  const discovered = discoverApiResources({
    domainModel: input.domainModel,
    useCases: input.useCases,
  });

  const architecture = buildApiArchitecture({
    startupName: input.startupName,
    resources: discovered.resources,
    events: discovered.events,
    engineeringSession: input.engineeringSession,
  });

  const validation = validateApiPackage({
    resources: discovered.resources,
    contracts: discovered.contracts,
    cycles: discovered.cycles,
    unusedCommandIds: discovered.unusedCommandIds,
    unusedQueryIds: discovered.unusedQueryIds,
    security: architecture.security,
    versioning: architecture.versioning,
    prerequisitesOk: true,
    missingPrerequisites: [],
  });

  const readiness = computeApiReadiness({
    resources: discovered.resources,
    operations: discovered.operations,
    cycles: discovered.cycles,
    architecture,
    validationErrorCount: validation.filter((v) => v.severity === "error")
      .length,
  });

  const roadmap = buildApiRoadmap({
    resources: discovered.resources,
    buildPlan: input.buildPlan,
  });

  const packageJson = {
    name: `${slug(input.startupName)}-api-package`,
    kind: "n0ro.api_architecture_package",
    startupName: input.startupName,
    resourceCount: discovered.resources.length,
    operationCount: discovered.operations.length,
    contractCount: discovered.contracts.length,
    readiness: readiness.overall,
    domainModelVersion: input.domainModel.version,
    backendPackageVersion: input.backendPackage.version,
    databasePackageVersion: input.databasePackage.version,
    buildPlanVersion: input.buildPlan.version,
    uagSessionVersion: input.uagSessionVersion,
  };

  const apiArchitectureMd = [
    architecture.overview,
    "",
    "## Resource Graph",
    "```mermaid",
    architecture.resourceGraphMermaid,
    "```",
    "",
    "## Command Flow",
    "```mermaid",
    architecture.commandFlowMermaid,
    "```",
    "",
    "## Query Flow",
    "```mermaid",
    architecture.queryFlowMermaid,
    "```",
    "",
    "## Integration",
    "```mermaid",
    architecture.integrationDiagramMermaid,
    "```",
  ].join("\n");

  const resourcesMd = [
    "# API Resources",
    "",
    ...discovered.resources.map(
      (r) =>
        `- **${r.name}** (${r.ownerContextName}) — ops: ${r.operations.join(", ")}; commands: ${r.commandIds.length}; queries: ${r.queryIds.length}`,
    ),
  ].join("\n");

  const contractsMd = [
    "# API Contracts (architecture only)",
    "",
    "No DTOs or schemas — contract intent only.",
    "",
    ...discovered.contracts.map(
      (c) => `- **${c.name}** (${c.kind}) — ${c.description}`,
    ),
  ].join("\n");

  const operationsMd = [
    "# Architectural Operations",
    "",
    "No HTTP verbs or route paths.",
    "",
    ...discovered.operations.map(
      (o) => `- **${o.name}** (${o.kind}) — ${o.description}`,
    ),
  ].join("\n");

  const securityMd = [
    "# Security Surface",
    "",
    architecture.security.authenticationFlow,
    "",
    architecture.security.authorizationSurface,
    "",
    "## Scopes",
    ...architecture.security.scopes.map((s) => `- ${s}`),
    "",
    "## Permissions",
    ...architecture.security.permissions.map((p) => `- ${p}`),
    "",
    `## Rate Limiting\n\n${architecture.security.rateLimitingStrategy}`,
    "",
    "## API Protection",
    ...architecture.security.apiProtection.map((p) => `- ${p}`),
  ].join("\n");

  const paginationMd = [
    "# Pagination Strategy",
    "",
    `Primary: **${architecture.pagination.primary}**`,
    "",
    `Alternatives: ${architecture.pagination.alternatives.join(", ")}`,
    "",
    architecture.pagination.rationale,
  ].join("\n");

  const versioningMd = [
    "# Versioning Strategy",
    "",
    architecture.versioning.policy,
    "",
    "## Compatibility Rules",
    ...architecture.versioning.compatibilityRules.map((r) => `- ${r}`),
    "",
    `## Deprecation\n\n${architecture.versioning.deprecationStrategy}`,
    "",
    `## Evolution\n\n${architecture.versioning.evolutionStrategy}`,
  ].join("\n");

  const eventsMd = [
    "# Event Interfaces",
    "",
    "Architectural publishers/consumers only — no broker implementation.",
    "",
    "```mermaid",
    architecture.consumerFlowMermaid,
    "```",
    "",
    ...discovered.events.map(
      (e) =>
        `- **${e.name}** (${e.role}) — ${e.description}; resources: ${e.relatedResourceIds.join(", ") || "—"}`,
    ),
  ].join("\n");

  const validationMd = [
    "# Validation",
    "",
    ...validation.map((v) => `- [${v.severity}/${v.type}] ${v.message}`),
    validation.length === 0 ? "- No issues" : "",
  ].join("\n");

  const roadmapMd = [
    "# API Architecture Roadmap",
    "",
    ...roadmap.map(
      (r) =>
        `${r.order}. **${r.title}** (${r.phaseName ?? "unscoped"}) — ${r.focus}`,
    ),
  ].join("\n");

  const readme = [
    `# API Package — ${input.startupName}`,
    "",
    "Production-ready **API architecture package**.",
    "",
    "This package does **not** include endpoints, controllers, DTOs, OpenAPI, GraphQL schemas, or implementation code.",
    "All files are generated through the Universal Artifact Generator.",
    "",
    `Resources: ${discovered.resources.length}`,
    `Operations: ${discovered.operations.length}`,
    `Contracts: ${discovered.contracts.length}`,
    `Readiness: ${readiness.overall}`,
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "api-package",
      type: "folder",
      path: "api-package",
      generator: "api",
      phase: "PH-003",
      folderMode: "merge",
    },
    md("README.md", "api-package/README.md", readme),
    md("api-architecture.md", "api-package/api-architecture.md", apiArchitectureMd),
    md("resources.md", "api-package/resources.md", resourcesMd),
    md("contracts.md", "api-package/contracts.md", contractsMd),
    md("operations.md", "api-package/operations.md", operationsMd),
    md("security.md", "api-package/security.md", securityMd),
    md("pagination.md", "api-package/pagination.md", paginationMd),
    md("versioning.md", "api-package/versioning.md", versioningMd),
    md("events.md", "api-package/events.md", eventsMd),
    md("validation.md", "api-package/validation.md", validationMd),
    md("roadmap.md", "api-package/roadmap.md", roadmapMd),
    {
      name: "api-package.json",
      type: "configuration",
      path: "api-package/api-package.json",
      generator: "api",
      phase: "PH-003",
      templateFormat: "json",
      templateBody: JSON.stringify(packageJson, null, 2),
    },
  ];

  const viaUag = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-003",
    generator: "api",
    instructions,
    sourceRequirementIds: discovered.resources
      .flatMap((r) =>
        input.domainModel.entities.find((e) => e.id === r.entityId)
          ?.relatedRequirements ?? [],
      )
      .slice(0, 80),
    sourceUseCaseIds: discovered.resources.flatMap((r) => r.useCaseIds).slice(0, 80),
    sourceDomainEntityIds: discovered.resources
      .map((r) => r.entityId)
      .filter((x): x is string => Boolean(x))
      .slice(0, 80),
    engineeringDecisionIds: [
      input.engineeringSession.apiArchitecture?.id,
    ].filter((x): x is string => Boolean(x)),
    buildPlanPhaseId: "PH-003",
  });

  assertNoImplementation(
    viaUag.artifacts.map((a) => a.content ?? "").join("\n"),
  );

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      backendPackageId: input.backendPackage.id,
      backendPackageVersion: input.backendPackage.version,
      databasePackageId: input.databasePackage.id,
      databasePackageVersion: input.databasePackage.version,
      domainModelId: input.domainModel.id,
      domainModelVersion: input.domainModel.version,
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      resources: discovered.resources,
      operations: discovered.operations,
      contracts: discovered.contracts,
      events: discovered.events,
      architecture,
      readiness,
      roadmap,
      validation: [
        ...validation,
        ...viaUag.errors.map((message) => ({
          id: crypto.randomUUID(),
          severity: "error" as const,
          type: "missing_prerequisite" as const,
          message: `UAG: ${message}`,
          resourceId: null,
        })),
      ],
      cycles: discovered.cycles,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportApiPackageArtifacts(
  payload: ApiPackagePayload,
  format: ExportFormat,
) {
  return exportArtifacts({
    format,
    projectId: payload.projectId,
    artifacts: payload.artifacts,
    manifest: {
      version: payload.version,
      generatedAt: new Date().toISOString(),
      projectId: payload.projectId,
      phase: "PH-003",
      generator: "api",
      artifacts: payload.artifacts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        path: a.metadata.path,
        version: a.version,
        checksum: a.checksum,
        generator: String(a.generator),
        phase: a.phase,
        dependencies: a.dependencies,
      })),
      dependencies: payload.operations.map((o) => ({
        from: o.id,
        to: o.resourceId,
      })),
    },
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "api",
    phase: "PH-003",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `API Package Generator produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  );
}
