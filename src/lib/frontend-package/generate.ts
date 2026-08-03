import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { discoverFrontendSurfaces } from "./discover";
import { buildFrontendArchitecture } from "./architecture";
import { validateFrontendPackage } from "./validation";
import { computeFrontendReadiness } from "./readiness";
import { buildFrontendRoadmap } from "./roadmap";
import type {
  FrontendPackageInputs,
  FrontendPackagePayload,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /from\s+["']next(\/|["'])/i,
  /export\s+default\s+function\s+\w+/i,
  /useState\s*\(/i,
  /useEffect\s*\(/i,
  /className\s*=\s*["'`{]/,
  /@tailwind\b/i,
  /@apply\s+/i,
  /<\s*html\b/i,
  /<\s*div\b[^>]*>/i,
  /<\s*button\b[^>]*>/i,
  /\.vue["'\s]/i,
  /createApp\s*\(/i,
];

export type GenerateFrontendPackageResult = {
  package: Omit<
    FrontendPackagePayload,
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

export function generateFrontendPackage(
  input: FrontendPackageInputs,
): GenerateFrontendPackageResult {
  const discovered = discoverFrontendSurfaces({
    useCases: input.useCases,
    apiPackage: input.apiPackage,
  });

  const architecture = buildFrontendArchitecture({
    startupName: input.startupName,
    screens: discovered.screens,
    navigation: discovered.navigation,
    engineeringSession: input.engineeringSession,
  });

  const validation = validateFrontendPackage({
    screens: discovered.screens,
    components: discovered.components,
    navigation: discovered.navigation,
    flows: discovered.flows,
    prerequisitesOk: true,
    missingPrerequisites: [],
  });

  const readiness = computeFrontendReadiness({
    screens: discovered.screens,
    components: discovered.components,
    navigation: discovered.navigation,
    flows: discovered.flows,
    architecture,
    validationErrorCount: validation.filter((v) => v.severity === "error")
      .length,
  });

  const roadmap = buildFrontendRoadmap({
    screens: discovered.screens,
    buildPlan: input.buildPlan,
  });

  const packageJson = {
    name: `${slug(input.startupName)}-frontend-package`,
    kind: "n0ro.frontend_architecture_package",
    startupName: input.startupName,
    screenCount: discovered.screens.length,
    layoutCount: discovered.layouts.length,
    componentCount: discovered.components.length,
    readiness: readiness.overall,
    domainModelVersion: input.domainModel.version,
    apiPackageVersion: input.apiPackage.version,
    backendPackageVersion: input.backendPackage.version,
    databasePackageVersion: input.databasePackage.version,
    buildPlanVersion: input.buildPlan.version,
    uagSessionVersion: input.uagSessionVersion,
  };

  const frontendArchitectureMd = [
    architecture.overview,
    "",
    "## Navigation Graph",
    "```mermaid",
    architecture.navigationGraphMermaid,
    "```",
    "",
    "## State Management (architecture)",
    `- Global: ${architecture.stateManagement.globalState.join("; ")}`,
    `- Session: ${architecture.stateManagement.sessionState.join("; ")}`,
    `- Cache: ${architecture.stateManagement.cache.join("; ")}`,
    `- Offline: ${architecture.stateManagement.offlineStrategy}`,
  ].join("\n");

  const screensMd = [
    "# Screens",
    "",
    ...discovered.screens.map(
      (s) =>
        `- **${s.name}** (${s.kind} / ${s.layout}) — ${s.purpose}; auth=${s.requiresAuth}`,
    ),
  ].join("\n");

  const navigationMd = [
    "# Navigation",
    "",
    "## Sidebar",
    ...discovered.navigation.sidebar.map((id) => `- ${id}`),
    "",
    "## Top Navigation",
    ...discovered.navigation.topNavigation.map((id) => `- ${id}`),
    "",
    "## Protected Routes",
    ...discovered.navigation.protectedRoutes.map((id) => `- ${id}`),
    "",
    "## Deep Links",
    ...discovered.navigation.deepLinks.map(
      (d) => `- ${d.screenId}: ${d.pathHint}`,
    ),
    "",
    "```mermaid",
    architecture.navigationGraphMermaid,
    "```",
  ].join("\n");

  const layoutsMd = [
    "# Layouts",
    "",
    ...discovered.layouts.map(
      (l) =>
        `- **${l.name}** (${l.kind}) — screens: ${l.screenIds.length}; ${l.purpose}`,
    ),
  ].join("\n");

  const componentsMd = [
    "# Components (architecture only)",
    "",
    "No React/Vue/HTML implementation.",
    "",
    ...discovered.components.map(
      (c) =>
        `- **${c.name}** (${c.kind}) — screens: ${c.screenIds.length}; ${c.purpose}`,
    ),
  ].join("\n");

  const stateMd = [
    "# State Management",
    "",
    "## Global State",
    ...architecture.stateManagement.globalState.map((x) => `- ${x}`),
    "",
    "## Session State",
    ...architecture.stateManagement.sessionState.map((x) => `- ${x}`),
    "",
    "## Local State",
    ...architecture.stateManagement.localState.map((x) => `- ${x}`),
    "",
    "## Cache",
    ...architecture.stateManagement.cache.map((x) => `- ${x}`),
    "",
    "## Optimistic Updates",
    ...architecture.stateManagement.optimisticUpdates.map((x) => `- ${x}`),
    "",
    `## Offline\n\n${architecture.stateManagement.offlineStrategy}`,
  ].join("\n");

  const formsMd = [
    "# Forms Architecture",
    "",
    architecture.forms.validationStrategy,
    "",
    architecture.forms.wizardStrategy,
    "",
    architecture.forms.errorStrategy,
    "",
    architecture.forms.submissionFlow,
    "",
    architecture.forms.draftSaving,
    "",
    "## Form Screens",
    ...architecture.forms.formScreenIds.map((id) => `- ${id}`),
  ].join("\n");

  const permissionsMd = [
    "# Permissions",
    "",
    "## Role Visibility",
    ...architecture.permissions.roleVisibility.map((x) => `- ${x}`),
    "",
    "## Route Guards",
    ...architecture.permissions.routeGuards.slice(0, 40).map((x) => `- ${x}`),
    "",
    "## Feature Access",
    ...architecture.permissions.featureAccess.map((x) => `- ${x}`),
  ].join("\n");

  const flowsMd = [
    "# User Flows",
    "",
    ...discovered.flows.flatMap((f) => [
      `## ${f.name}`,
      "",
      "```mermaid",
      f.mermaid,
      "```",
      "",
    ]),
  ].join("\n");

  const validationMd = [
    "# Validation",
    "",
    ...validation.map((v) => `- [${v.severity}/${v.type}] ${v.message}`),
    validation.length === 0 ? "- No issues" : "",
  ].join("\n");

  const roadmapMd = [
    "# Frontend Architecture Roadmap",
    "",
    ...roadmap.map(
      (r) =>
        `${r.order}. **${r.title}** (${r.phaseName ?? "unscoped"}) — ${r.focus}`,
    ),
  ].join("\n");

  const readme = [
    `# Frontend Package — ${input.startupName}`,
    "",
    "Production-ready **frontend architecture package**.",
    "",
    "This package does **not** include React, Next.js, Vue, HTML, CSS, Tailwind, or implementation code.",
    "All files are generated through the Universal Artifact Generator.",
    "",
    `Screens: ${discovered.screens.length}`,
    `Layouts: ${discovered.layouts.length}`,
    `Components: ${discovered.components.length}`,
    `Readiness: ${readiness.overall}`,
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "frontend-package",
      type: "folder",
      path: "frontend-package",
      generator: "frontend",
      phase: "PH-004",
      folderMode: "merge",
    },
    md("README.md", "frontend-package/README.md", readme),
    md(
      "frontend-architecture.md",
      "frontend-package/frontend-architecture.md",
      frontendArchitectureMd,
    ),
    md("screens.md", "frontend-package/screens.md", screensMd),
    md("navigation.md", "frontend-package/navigation.md", navigationMd),
    md("layouts.md", "frontend-package/layouts.md", layoutsMd),
    md("components.md", "frontend-package/components.md", componentsMd),
    md(
      "state-management.md",
      "frontend-package/state-management.md",
      stateMd,
    ),
    md("forms.md", "frontend-package/forms.md", formsMd),
    md("permissions.md", "frontend-package/permissions.md", permissionsMd),
    md("user-flows.md", "frontend-package/user-flows.md", flowsMd),
    md("validation.md", "frontend-package/validation.md", validationMd),
    md("roadmap.md", "frontend-package/roadmap.md", roadmapMd),
    {
      name: "frontend-package.json",
      type: "configuration",
      path: "frontend-package/frontend-package.json",
      generator: "frontend",
      phase: "PH-004",
      templateFormat: "json",
      templateBody: JSON.stringify(packageJson, null, 2),
    },
  ];

  const viaUag = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-004",
    generator: "frontend",
    instructions,
    sourceUseCaseIds: discovered.screens
      .flatMap((s) => s.sourceUseCaseIds)
      .slice(0, 80),
    sourceDomainEntityIds: input.apiPackage.resources
      .map((r) => r.entityId)
      .filter((x): x is string => Boolean(x))
      .slice(0, 80),
    engineeringDecisionIds: [
      input.engineeringSession.softwareArchitecture?.id,
    ].filter((x): x is string => Boolean(x)),
    buildPlanPhaseId: "PH-004",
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
      apiPackageId: input.apiPackage.id,
      apiPackageVersion: input.apiPackage.version,
      domainModelId: input.domainModel.id,
      domainModelVersion: input.domainModel.version,
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      screens: discovered.screens,
      layouts: discovered.layouts,
      components: discovered.components,
      navigation: discovered.navigation,
      flows: discovered.flows,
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
          screenId: null,
        })),
      ],
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
    uagWarnings: viaUag.warnings,
  };
}

export function exportFrontendPackageArtifacts(
  payload: FrontendPackagePayload,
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
      phase: "PH-004",
      generator: "frontend",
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
      dependencies: payload.screens.flatMap((s) =>
        s.sourceResourceIds.map((to) => ({ from: s.id, to })),
      ),
    },
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "frontend",
    phase: "PH-004",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImplementation(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Frontend Package Generator produced banned implementation pattern: ${re.source}`,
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
