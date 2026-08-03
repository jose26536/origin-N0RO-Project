import { registerPackage } from "../registry";
import { generateCursorPackage } from "@/lib/cursor-package";
import { generateClaudePackage } from "@/lib/claude-package";
import { generateGitHubPackage } from "@/lib/github-package";
import {
  createArtifactsViaUag,
  type ArtifactInstruction,
} from "@/lib/universal-artifact-generator";
import type { PackageHandlerResult } from "../types";

let registered = false;

export function resetBuiltinRegistrationForTests(): void {
  registered = false;
}

function checksum(paths: string[], extra: string): string {
  const raw = `${paths.join("|")}|${extra}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `art_${(h >>> 0).toString(16)}`;
}

function verifyCommands(): string[] {
  return ["npm install", "npm run lint", "npm test", "npm run build"];
}

function stubPackageViaUag(input: {
  projectId: string;
  startupName: string;
  packageId: string;
  folder: string;
  title: string;
  body: string;
}): PackageHandlerResult {
  const instructions: ArtifactInstruction[] = [
    {
      name: input.folder,
      type: "folder",
      path: input.folder,
      generator: "documentation",
      phase: "PH-ORCH",
      folderMode: "merge",
    },
    {
      name: "README.md",
      type: "documentation",
      path: `${input.folder}/README.md`,
      generator: "documentation",
      phase: "PH-ORCH",
      templateFormat: "markdown",
      templateBody: [
        `# ${input.title} — ${input.startupName}`,
        "",
        input.body,
        "",
        "## Verification required",
        ...verifyCommands().map((c) => `- \`${c}\``),
      ].join("\n"),
    },
  ];
  const via = createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-ORCH",
    generator: "documentation",
    instructions,
  });
  if (via.errors.length) {
    return {
      ok: false,
      kind: input.packageId,
      paths: [],
      checksum: "failed",
      log: via.errors,
      error: via.errors.join("; "),
    };
  }
  const paths = via.artifacts.map((a) => a.metadata.path);
  return {
    ok: true,
    kind: input.packageId,
    paths,
    checksum: checksum(paths, input.body),
    log: [`${input.packageId} artifacts via UAG`, ...verifyCommands()],
  };
}

/** Register built-in packages once. Future packages call registerPackage themselves. */
export function ensureBuiltinPackagesRegistered(): void {
  if (registered) return;
  registered = true;

  registerPackage(
    {
      id: "cursor",
      name: "Cursor Package",
      version: "1.0.0",
      dependsOn: [],
      produces: ["cursor-workspace"],
      consumes: ["project-specification"],
      priority: 10,
      estimatedDurationMinutes: 15,
      canRunInParallel: true,
      verification: verifyCommands(),
      invalidatesOn: ["modules", "architecture", "roadmap", "folderStructure"],
    },
    (ctx) => {
      const result = generateCursorPackage({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        projectSpecification: ctx.projectSpecification,
        uagSessionId: "orch-uag",
        uagSessionVersion: 1,
      });
      if (result.uagErrors.length) {
        return {
          ok: false,
          kind: "cursor-workspace",
          paths: [],
          checksum: "failed",
          log: result.uagErrors,
          error: result.uagErrors.join("; "),
        };
      }
      const paths = result.package.artifacts.map((a) => a.metadata.path);
      return {
        ok: true,
        kind: "cursor-workspace",
        paths,
        checksum: checksum(paths, String(result.package.sprints.length)),
        log: [
          `Cursor workspace: ${result.package.sprints.length} sprints`,
          ...verifyCommands(),
        ],
      };
    },
  );

  registerPackage(
    {
      id: "claude",
      name: "Claude Package",
      version: "1.0.0",
      dependsOn: ["cursor"],
      produces: ["claude-review"],
      consumes: ["project-specification", "cursor-workspace"],
      priority: 20,
      estimatedDurationMinutes: 10,
      canRunInParallel: false,
      verification: verifyCommands(),
      invalidatesOn: ["modules", "architecture", "overview"],
    },
    (ctx) => {
      const result = generateClaudePackage({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        projectSpecification: ctx.projectSpecification,
        uagSessionId: "orch-uag",
        uagSessionVersion: 1,
      });
      if (result.uagErrors.length) {
        return {
          ok: false,
          kind: "claude-review",
          paths: [],
          checksum: "failed",
          log: result.uagErrors,
          error: result.uagErrors.join("; "),
        };
      }
      const paths = result.package.artifacts.map((a) => a.metadata.path);
      return {
        ok: true,
        kind: "claude-review",
        paths,
        checksum: checksum(paths, String(result.package.readiness.overall)),
        log: [
          `Claude reviews: ${result.package.reviews.length}`,
          ...verifyCommands(),
        ],
      };
    },
  );

  registerPackage(
    {
      id: "documentation",
      name: "Documentation Package",
      version: "1.0.0",
      dependsOn: [],
      produces: ["documentation"],
      consumes: ["project-specification"],
      priority: 15,
      estimatedDurationMinutes: 8,
      canRunInParallel: true,
      verification: verifyCommands(),
      invalidatesOn: ["overview", "architecture"],
    },
    (ctx) =>
      stubPackageViaUag({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        packageId: "documentation",
        folder: "documentation-package",
        title: "Documentation Package",
        body: [
          "Documentation generated from Project Specification overview and architecture only.",
          ctx.projectSpecification.specification.overview.vision,
          ctx.projectSpecification.specification.architecture.summary,
        ].join("\n\n"),
      }),
  );

  registerPackage(
    {
      id: "qa",
      name: "QA Package",
      version: "1.0.0",
      dependsOn: ["cursor", "claude"],
      produces: ["qa-reports"],
      consumes: ["project-specification", "cursor-workspace", "claude-review"],
      priority: 30,
      estimatedDurationMinutes: 12,
      canRunInParallel: false,
      verification: verifyCommands(),
      invalidatesOn: ["modules", "roadmap"],
    },
    (ctx) => {
      const qaModules = ctx.projectSpecification.specification.modules.filter(
        (m) => m.layer === "qa",
      );
      return stubPackageViaUag({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        packageId: "qa",
        folder: "orchestrator-qa-package",
        title: "QA Package (Orchestrated)",
        body: [
          "QA verification surfaces from Project Specification QA modules.",
          ...qaModules.map((m) => `- ${m.name}: ${m.purpose}`),
          qaModules.length === 0
            ? "No QA-layer modules in specification — report gap without inventing tests."
            : "",
        ].join("\n"),
      });
    },
  );

  registerPackage(
    {
      id: "github",
      name: "GitHub Package",
      version: "1.0.0",
      dependsOn: ["cursor", "claude", "qa"],
      produces: ["github-workspace"],
      consumes: [
        "project-specification",
        "cursor-workspace",
        "claude-review",
        "qa-reports",
      ],
      priority: 40,
      estimatedDurationMinutes: 10,
      canRunInParallel: false,
      verification: verifyCommands(),
      invalidatesOn: ["roadmap", "modules"],
    },
    (ctx) => {
      const result = generateGitHubPackage({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        projectSpecification: ctx.projectSpecification,
        uagSessionId: "orch-uag",
        uagSessionVersion: 1,
      });
      if (result.uagErrors.length) {
        return {
          ok: false,
          kind: "github-workspace",
          paths: [],
          checksum: "failed",
          log: result.uagErrors,
          error: result.uagErrors.join("; "),
        };
      }
      const paths = result.package.artifacts.map((a) => a.metadata.path);
      return {
        ok: true,
        kind: "github-workspace",
        paths,
        checksum: checksum(paths, String(result.package.milestones.length)),
        log: [
          `GitHub milestones: ${result.package.milestones.length}`,
          ...verifyCommands(),
        ],
      };
    },
  );

  registerPackage(
    {
      id: "production",
      name: "Production Package",
      version: "1.0.0",
      dependsOn: ["github", "qa"],
      produces: ["production-readiness"],
      consumes: ["github-workspace", "qa-reports", "project-specification"],
      priority: 50,
      estimatedDurationMinutes: 10,
      canRunInParallel: false,
      verification: verifyCommands(),
      invalidatesOn: ["any"],
    },
    (ctx) =>
      stubPackageViaUag({
        projectId: ctx.projectId,
        startupName: ctx.startupName,
        packageId: "production",
        folder: "production-package",
        title: "Production Package",
        body: [
          "Production readiness gate after GitHub + QA packages.",
          `Spec readiness: ${ctx.projectSpecification.specification.readiness.overall}`,
          "Deploy only after verification checklist passes.",
        ].join("\n\n"),
      }),
  );
}

// Auto-register on import
ensureBuiltinPackagesRegistered();
