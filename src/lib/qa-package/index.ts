import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import type {
  QaPackageInputs,
  QaPackagePayload,
  QaPackageStatus,
  QaSurfaceSpec,
} from "./types";

/**
 * Discover QA surfaces from Frontend screens, API resources, and Backend modules.
 * Architecture only — never invent tests or generate code.
 */
export function discoverQaSurfaces(input: {
  frontendPackage: QaPackageInputs["frontendPackage"];
  apiPackage: QaPackageInputs["apiPackage"];
  backendPackage: QaPackageInputs["backendPackage"];
}): QaSurfaceSpec[] {
  const surfaces: QaSurfaceSpec[] = [];

  for (const screen of input.frontendPackage.screens) {
    surfaces.push({
      id: `QA-E2E-${screen.id}`,
      name: `E2E — ${screen.name}`,
      kind: "e2e",
      sourceScreenIds: [screen.id],
      sourceResourceIds: [...screen.sourceResourceIds],
      sourceModuleIds: [],
      purpose: `End-to-end verification surface for screen ${screen.name}`,
    });
    if (screen.kind === "form" || screen.kind === "auth") {
      surfaces.push({
        id: `QA-A11Y-${screen.id}`,
        name: `Accessibility — ${screen.name}`,
        kind: "accessibility",
        sourceScreenIds: [screen.id],
        sourceResourceIds: [],
        sourceModuleIds: [],
        purpose: `Accessibility verification surface for ${screen.name}`,
      });
    }
  }

  for (const resource of input.apiPackage.resources) {
    surfaces.push({
      id: `QA-CTR-${resource.id}`,
      name: `Contract — ${resource.name}`,
      kind: "contract",
      sourceScreenIds: [],
      sourceResourceIds: [resource.id],
      sourceModuleIds: [],
      purpose: `Contract verification for API resource ${resource.name}`,
    });
  }

  for (const mod of input.backendPackage.modules) {
    surfaces.push({
      id: `QA-INT-${mod.id}`,
      name: `Integration — ${mod.name}`,
      kind: "integration",
      sourceScreenIds: [],
      sourceResourceIds: [],
      sourceModuleIds: [mod.id],
      purpose: `Integration verification for backend module ${mod.name}`,
    });
    surfaces.push({
      id: `QA-UNIT-${mod.id}`,
      name: `Unit — ${mod.name}`,
      kind: "unit",
      sourceScreenIds: [],
      sourceResourceIds: [],
      sourceModuleIds: [mod.id],
      purpose: `Unit verification boundary for ${mod.name}`,
    });
  }

  surfaces.push({
    id: "QA-SEC-SURFACE",
    name: "Security verification surface",
    kind: "security",
    sourceScreenIds: input.frontendPackage.screens
      .filter((s) => s.requiresAuth)
      .map((s) => s.id)
      .slice(0, 20),
    sourceResourceIds: input.apiPackage.resources.map((r) => r.id).slice(0, 20),
    sourceModuleIds: [],
    purpose: "Security verification across auth screens and API resources",
  });

  surfaces.push({
    id: "QA-PERF-SURFACE",
    name: "Performance verification surface",
    kind: "performance",
    sourceScreenIds: input.frontendPackage.screens
      .filter((s) => s.kind === "dashboard" || s.kind === "list")
      .map((s) => s.id),
    sourceResourceIds: input.apiPackage.resources
      .filter((r) => r.operations.includes("search") || r.operations.includes("read"))
      .map((r) => r.id),
    sourceModuleIds: [],
    purpose: "Performance verification for list/dashboard and read/search surfaces",
  });

  return surfaces;
}

export function generateQaPackage(input: QaPackageInputs): {
  package: Omit<
    QaPackagePayload,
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
} {
  const surfaces = discoverQaSurfaces({
    frontendPackage: input.frontendPackage,
    apiPackage: input.apiPackage,
    backendPackage: input.backendPackage,
  });

  const validation =
    surfaces.length === 0
      ? [
          {
            id: crypto.randomUUID(),
            severity: "error" as const,
            type: "missing_surface",
            message: "No QA surfaces discovered from approved packages",
          },
        ]
      : [];

  const overall = Math.max(
    0,
    Math.min(100, 40 + Math.min(40, surfaces.length) - validation.length * 10),
  );

  const readme = [
    `# QA Package — ${input.startupName}`,
    "",
    "QA architecture package only. No test code, runners, or implementation.",
    `Surfaces: ${surfaces.length}`,
    `Readiness: ${overall}`,
  ].join("\n");

  const surfacesMd = [
    "# QA Surfaces",
    "",
    ...surfaces.map(
      (s) => `- **${s.name}** (${s.kind}) — ${s.purpose}`,
    ),
  ].join("\n");

  const packageJson = {
    name: `${slug(input.startupName)}-qa-package`,
    kind: "n0ro.qa_architecture_package",
    surfaceCount: surfaces.length,
    readiness: overall,
    frontendPackageVersion: input.frontendPackage.version,
    apiPackageVersion: input.apiPackage.version,
    backendPackageVersion: input.backendPackage.version,
  };

  const instructions: ArtifactInstruction[] = [
    {
      name: "qa-package",
      type: "folder",
      path: "qa-package",
      generator: "qa",
      phase: "PH-005",
      folderMode: "merge",
    },
    {
      name: "README.md",
      type: "documentation",
      path: "qa-package/README.md",
      generator: "qa",
      phase: "PH-005",
      templateFormat: "markdown",
      templateBody: readme,
    },
    {
      name: "surfaces.md",
      type: "documentation",
      path: "qa-package/surfaces.md",
      generator: "qa",
      phase: "PH-005",
      templateFormat: "markdown",
      templateBody: surfacesMd,
    },
    {
      name: "qa-package.json",
      type: "configuration",
      path: "qa-package/qa-package.json",
      generator: "qa",
      phase: "PH-005",
      templateFormat: "json",
      templateBody: JSON.stringify(packageJson, null, 2),
    },
  ];

  const viaUag = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-005",
    generator: "qa",
    instructions,
    buildPlanPhaseId: "PH-005",
  });

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      frontendPackageId: input.frontendPackage.id,
      frontendPackageVersion: input.frontendPackage.version,
      apiPackageId: input.apiPackage.id,
      apiPackageVersion: input.apiPackage.version,
      backendPackageId: input.backendPackage.id,
      backendPackageVersion: input.backendPackage.version,
      domainModelId: input.domainModel.id,
      domainModelVersion: input.domainModel.version,
      buildPlanId: input.buildPlan.id,
      buildPlanVersion: input.buildPlan.version,
      surfaces,
      coverageNotes: [
        "Surfaces grounded in Frontend screens, API resources, and Backend modules only",
        "No test implementations generated",
      ],
      readiness: {
        overall,
        explanation:
          "Based on discovered surface count from approved packages and validation errors",
      },
      validation: [
        ...validation,
        ...viaUag.errors.map((message) => ({
          id: crypto.randomUUID(),
          severity: "error" as const,
          type: "uag",
          message: `UAG: ${message}`,
        })),
      ],
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function createQaPackageSession(input: {
  id: string;
  version: number;
  inputs: QaPackageInputs;
  previous?: QaPackagePayload | null;
}): QaPackagePayload {
  const now = new Date().toISOString();
  const generated = generateQaPackage(input.inputs);
  const failed =
    generated.uagErrors.length > 0 ||
    generated.package.validation.some((v) => v.severity === "error");
  return {
    ...generated.package,
    id: input.id,
    version: input.version,
    status: failed ? "failed" : "completed",
    exports: [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: `QA package v${input.version} — ${generated.package.surfaces.length} surfaces`,
        createdAt: now,
      },
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

export function exportQaPackageArtifacts(
  payload: QaPackagePayload,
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
      phase: "PH-005",
      generator: "qa",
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
      dependencies: [],
    },
  });
}

export function applyQaExport(
  session: QaPackagePayload,
  format: ExportFormat,
): QaPackagePayload {
  const pkg = exportQaPackageArtifacts(session, format);
  return {
    ...session,
    exports: [...session.exports.slice(-20), pkg],
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: "export",
        note: `Exported ${format}`,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function transitionQaPackageStatus(
  session: QaPackagePayload,
  to: QaPackageStatus,
): QaPackagePayload {
  const now = new Date().toISOString();
  return {
    ...session,
    status: to,
    approvedAt:
      to === "approved" || to === "completed" ? now : session.approvedAt,
    updatedAt: now,
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Status ${session.status} → ${to}`,
        createdAt: now,
      },
    ],
  };
}

function slug(name: string): string {
  return (
    name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "project"
  );
}

export * from "./types";
