import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import type { GitHubPackageInputs, GitHubPackagePayload } from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateGitHubPackage(input: GitHubPackageInputs): {
  package: Omit<
    GitHubPackagePayload,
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
  const spec = input.projectSpecification.specification;
  const branchStrategy = [
    "main — production-ready only",
    "develop — integration branch",
    "sprint/SPRINT_NNN — one branch per Cursor sprint",
    "hotfix/* — production fixes only",
  ];
  const commitConvention = [
    "feat(SPRINT_NNN): …",
    "fix(SPRINT_NNN): …",
    "docs(SPRINT_NNN): …",
    "chore(SPRINT_NNN): …",
    "Reference task ids from Cursor Package when applicable",
  ];
  const labels = [
    "sprint",
    "backend",
    "frontend",
    "api",
    "database",
    "qa",
    "security",
    "blocked",
    "ready-for-review",
    "spec-aligned",
  ];
  const milestones = spec.roadmap.map((p) => ({
    id: `GH-MS-${p.phaseId}`,
    title: p.phaseName,
    description: `Packages: ${p.packages.join(", ") || "none"} — grounded in Project Specification roadmap`,
  }));
  const mergeStrategy = [
    "Squash merge preferred for sprint branches",
    "Require lint, tests, and build checks",
    "Require review checklist from Cursor/Claude packages",
    "No force-push to main or develop",
  ];

  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    spec,
    branchStrategy,
    commitConvention,
    labels,
    milestones,
    mergeStrategy,
  });

  assertNoImpl(viaUag.artifacts.map((a) => a.content ?? "").join("\n"));

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      projectSpecificationId: input.projectSpecification.id,
      projectSpecificationVersion: input.projectSpecification.version,
      uagSessionId: input.uagSessionId,
      uagSessionVersion: input.uagSessionVersion,
      branchStrategy,
      commitConvention,
      labels,
      milestones,
      mergeStrategy,
      validation: viaUag.errors.map((message) => ({
        id: crypto.randomUUID(),
        severity: "error" as const,
        type: "uag",
        message: `UAG: ${message}`,
      })),
      readiness: {
        overall:
          milestones.length === 0
            ? 0
            : Math.max(
                0,
                Math.min(100, 100 - viaUag.errors.length * 15),
              ),
        explanation:
          milestones.length === 0
            ? "No roadmap milestones assembled yet"
            : viaUag.errors.length === 0
              ? `GitHub package ready — ${milestones.length} roadmap milestone(s) mapped`
              : `Ready with ${viaUag.errors.length} UAG validation issue(s)`,
      },
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportGitHubPackageArtifacts(
  payload: GitHubPackagePayload,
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
      phase: "PH-GITHUB",
      generator: "github",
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

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  spec: GitHubPackageInputs["projectSpecification"]["specification"];
  branchStrategy: string[];
  commitConvention: string[];
  labels: string[];
  milestones: GitHubPackagePayload["milestones"];
  mergeStrategy: string[];
}) {
  const {
    startupName,
    spec,
    branchStrategy,
    commitConvention,
    labels,
    milestones,
    mergeStrategy,
  } = input;

  const prTemplate = [
    "## Summary",
    "<!-- Grounded in Project Specification module(s) -->",
    "",
    "## Sprint",
    "- [ ] SPRINT_NNN",
    "",
    "## Validation",
    "- [ ] npm install",
    "- [ ] npm run lint",
    "- [ ] npm test",
    "- [ ] npm run build",
    "",
    "## Spec alignment",
    "- [ ] No invented modules",
    "- [ ] Protected engines untouched",
  ].join("\n");

  const bugTemplate = [
    "## Bug",
    "",
    "## Spec module",
    "",
    "## Steps",
    "",
    "## Expected",
    "",
    "## Actual",
  ].join("\n");

  const featureTemplate = [
    "## Feature",
    "",
    "## Project Specification reference",
    "- Module id:",
    "- Layer:",
    "",
    "## Acceptance",
    "- [ ]",
  ].join("\n");

  const issueTemplate = [
    "## Issue",
    "",
    "Tied to Project Specification only.",
    "",
    "## Type",
    "- [ ] Bug",
    "- [ ] Feature",
    "- [ ] Chore",
  ].join("\n");

  const codeowners = [
    "# CODEOWNERS — architecture owners by folder",
    "project/backend/ @backend-owners",
    "project/frontend/ @frontend-owners",
    "project/database/ @data-owners",
    "project/tests/ @qa-owners",
    "project/docs/ @docs-owners",
  ].join("\n");

  const ciWorkflow = [
    "# CI Workflow (documentation — not executable YAML engine output)",
    "name: Continuous Validation",
    "on: [pull_request]",
    "jobs:",
    "  validate:",
    "    steps:",
    "      - npm install",
    "      - npm run lint",
    "      - npm test",
    "      - npm run build",
  ].join("\n");

  const releaseNotes = [
    `# Release Notes — ${startupName}`,
    "",
    "Synchronized with Project Specification roadmap.",
    "",
    ...milestones.map(
      (m) => `## ${m.title}\n\n${m.description}\n`,
    ),
  ].join("\n");

  const semver = [
    "# Semantic Versioning",
    "",
    "MAJOR — breaking architecture changes in Project Specification",
    "MINOR — new roadmap phase / module set",
    "PATCH — documentation or checklist-only updates",
  ].join("\n");

  const branchesMd = [
    "# Branch Strategy",
    "",
    ...branchStrategy.map((b) => `- ${b}`),
  ].join("\n");

  const commitsMd = [
    "# Commit Convention",
    "",
    ...commitConvention.map((c) => `- ${c}`),
  ].join("\n");

  const labelsMd = [
    "# Labels",
    "",
    ...labels.map((l) => `- \`${l}\``),
  ].join("\n");

  const mergeMd = [
    "# Merge Strategy",
    "",
    ...mergeStrategy.map((m) => `- ${m}`),
  ].join("\n");

  const milestonesMd = [
    "# Milestones",
    "",
    ...milestones.map((m) => `- **${m.title}** (${m.id}) — ${m.description}`),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "github-package",
      type: "folder",
      path: "github-package",
      generator: "github",
      phase: "PH-GITHUB",
      folderMode: "merge",
    },
    {
      name: ".github",
      type: "folder",
      path: "github-package/.github",
      generator: "github",
      phase: "PH-GITHUB",
      folderMode: "merge",
    },
    md("BRANCH_STRATEGY.md", "github-package/BRANCH_STRATEGY.md", branchesMd),
    md("COMMIT_CONVENTION.md", "github-package/COMMIT_CONVENTION.md", commitsMd),
    md("LABELS.md", "github-package/LABELS.md", labelsMd),
    md("MILESTONES.md", "github-package/MILESTONES.md", milestonesMd),
    md("MERGE_STRATEGY.md", "github-package/MERGE_STRATEGY.md", mergeMd),
    md("RELEASE_NOTES.md", "github-package/RELEASE_NOTES.md", releaseNotes),
    md("SEMVER.md", "github-package/SEMVER.md", semver),
    md("CODEOWNERS.md", "github-package/CODEOWNERS.md", codeowners),
    md(
      "pull_request_template.md",
      "github-package/.github/pull_request_template.md",
      prTemplate,
    ),
    md(
      "bug_report.md",
      "github-package/.github/ISSUE_TEMPLATE/bug_report.md",
      bugTemplate,
    ),
    md(
      "feature_request.md",
      "github-package/.github/ISSUE_TEMPLATE/feature_request.md",
      featureTemplate,
    ),
    md(
      "issue.md",
      "github-package/.github/ISSUE_TEMPLATE/issue.md",
      issueTemplate,
    ),
    md(
      "ci.md",
      "github-package/.github/workflows/ci.md",
      ciWorkflow,
    ),
    {
      name: "github-package.json",
      type: "configuration",
      path: "github-package/github-package.json",
      generator: "github",
      phase: "PH-GITHUB",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.github_collaboration_workspace",
          startupName,
          milestoneCount: milestones.length,
          moduleCount: spec.modules.length,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-GITHUB",
    generator: "github",
    instructions,
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "github",
    phase: "PH-GITHUB",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `GitHub Package produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
