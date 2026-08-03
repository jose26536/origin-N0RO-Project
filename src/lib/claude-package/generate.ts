import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import type {
  ClaudePackageInputs,
  ClaudePackagePayload,
  ClaudeReviewSection,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /from\s+["']next(\/|["'])/i,
  /model\s+\w+\s*\{/,
  /CREATE\s+TABLE/i,
  /useState\s*\(/i,
  /export\s+default\s+function\s+\w+/i,
  /className\s*=\s*["'`{]/,
];

export function generateClaudePackage(input: ClaudePackageInputs): {
  package: Omit<
    ClaudePackagePayload,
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
  const reviews = buildReviews(spec);
  const sprintCritiques = spec.roadmap.map((phase) => ({
    id: `SCR-${phase.phaseId}`,
    phaseName: phase.phaseName,
    critique: [
      `Phase ${phase.order} (${phase.phaseName}) packages: ${phase.packages.join(", ") || "none"}`,
      "Confirm module coverage from Project Specification before implementation",
      "Do not invent modules outside assembled module list",
    ],
  }));

  const blockers = [
    ...spec.validation
      .filter((v) => v.severity === "error")
      .map((v) => v.message),
    ...(spec.dependencies.cycles.length
      ? [`Dependency cycles: ${spec.dependencies.cycles.length}`]
      : []),
  ];

  const productionReadiness = {
    score: Math.max(
      0,
      Math.min(100, spec.readiness.overall - blockers.length * 10),
    ),
    blockers,
    notes: [
      "Claude reviews engineering quality only — no implementation code",
      "All findings grounded in Project Specification",
      `Assembled modules: ${spec.modules.length}`,
    ],
  };

  const readiness = {
    overall: Math.round(
      reviews.reduce((s, r) => s + r.score, 0) / Math.max(1, reviews.length),
    ),
    explanation:
      "Average of architecture, security, performance, scalability, and tech-debt review scores",
  };

  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    spec,
    reviews,
    sprintCritiques,
    productionReadiness,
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
      reviews,
      sprintCritiques,
      productionReadiness,
      validation: viaUag.errors.map((message) => ({
        id: crypto.randomUUID(),
        severity: "error" as const,
        type: "uag",
        message: `UAG: ${message}`,
      })),
      readiness,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

export function exportClaudePackageArtifacts(
  payload: ClaudePackagePayload,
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
      phase: "PH-CLAUDE",
      generator: "claude",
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

function buildReviews(
  spec: ClaudePackageInputs["projectSpecification"]["specification"],
): ClaudeReviewSection[] {
  const layerCount = new Set(spec.modules.map((m) => m.layer)).size;
  const errCount = spec.validation.filter((v) => v.severity === "error").length;

  return [
    {
      id: "REV-ARCH",
      title: "Architecture Review",
      findings: [
        spec.architecture.summary,
        `Layers present: ${layerCount}/5`,
        ...spec.architecture.layers.map(
          (l) => `${l.name}: ${l.responsibilities.join("; ")}`,
        ),
      ],
      risks: errCount
        ? [`Specification validation errors: ${errCount}`]
        : ["No architecture validation errors in Project Specification"],
      recommendations: [
        "Preserve Backend → Database → API → Frontend → QA order",
        "Do not invent modules outside Project Specification",
      ],
      score: clamp(55 + layerCount * 8 - errCount * 10),
    },
    {
      id: "REV-SEC",
      title: "Security Review",
      findings: [
        "Auth and ownership boundaries must follow assembled module ownership",
        `Modules with ownership context: ${spec.modules.filter((m) => m.ownerContextId).length}`,
      ],
      risks: [
        "Unowned frontend/qa modules require explicit auth checks during implementation sprints",
      ],
      recommendations: [
        "Never commit secrets",
        "Respect protected N0RO engines — implement only under project/",
      ],
      score: clamp(70 - errCount * 5),
    },
    {
      id: "REV-PERF",
      title: "Performance Review",
      findings: [
        `API-layer modules: ${spec.modules.filter((m) => m.layer === "api").length}`,
        `Frontend modules: ${spec.modules.filter((m) => m.layer === "frontend").length}`,
      ],
      risks: ["List/search surfaces need pagination discipline in later sprints"],
      recommendations: [
        "Keep hot paths inside current sprint module boundaries",
      ],
      score: clamp(65 + Math.min(20, spec.modules.length)),
    },
    {
      id: "REV-SCALE",
      title: "Scalability Review",
      findings: [
        `Roadmap phases: ${spec.roadmap.length}`,
        ...spec.readiness.dimensions
          .filter((d) => d.id === "scalability")
          .map((d) => `Spec scalability score: ${d.score}`),
      ],
      risks: spec.dependencies.cycles.length
        ? ["Circular dependencies block scale"]
        : ["No cycles detected in assembled graph"],
      recommendations: [
        "Ship by milestone; avoid collapsing phases",
      ],
      score: clamp(
        spec.readiness.dimensions.find((d) => d.id === "scalability")?.score ??
          60,
      ),
    },
    {
      id: "REV-DEBT",
      title: "Technical Debt Review",
      findings: [
        `Validation warnings: ${spec.validation.filter((v) => v.severity === "warning").length}`,
        `Module count: ${spec.modules.length}`,
      ],
      risks: [
        "Large module counts without phased delivery increase debt risk",
      ],
      recommendations: [
        "Track debt only against Project Specification modules — never invent debt items",
      ],
      score: clamp(75 - Math.max(0, spec.modules.length - 40)),
    },
    {
      id: "REV-DESIGN",
      title: "Design Review",
      findings: [
        spec.overview.vision,
        spec.overview.systemScope,
      ],
      risks: [],
      recommendations: [
        "Folder structure remains architecture-only until Cursor sprints execute",
        ...spec.folderStructure.slice(0, 8).map((f) => `Honor ${f.path}`),
      ],
      score: clamp(80 - errCount * 5),
    },
  ];
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  spec: ClaudePackageInputs["projectSpecification"]["specification"];
  reviews: ClaudeReviewSection[];
  sprintCritiques: ClaudePackagePayload["sprintCritiques"];
  productionReadiness: ClaudePackagePayload["productionReadiness"];
}) {
  const { startupName, spec, reviews, sprintCritiques, productionReadiness } =
    input;

  const arch = reviews.find((r) => r.id === "REV-ARCH")!;
  const sec = reviews.find((r) => r.id === "REV-SEC")!;
  const perf = reviews.find((r) => r.id === "REV-PERF")!;
  const debt = reviews.find((r) => r.id === "REV-DEBT")!;

  const risksMd = [
    "# Risk Assessment",
    "",
    ...reviews.flatMap((r) => [
      `## ${r.title}`,
      ...r.risks.map((x) => `- ${x}`),
      "",
    ]),
  ].join("\n");

  const refactorMd = [
    "# Refactoring Plan",
    "",
    "Grounded only in Project Specification gaps — no invented features.",
    "",
    ...reviews.flatMap((r) =>
      r.recommendations.map((x) => `- (${r.title}) ${x}`),
    ),
  ].join("\n");

  const prodMd = [
    "# Production Readiness Review",
    "",
    `Score: **${productionReadiness.score}**`,
    "",
    "## Blockers",
    ...(productionReadiness.blockers.length
      ? productionReadiness.blockers.map((b) => `- ${b}`)
      : ["- None from Project Specification validation"]),
    "",
    "## Notes",
    ...productionReadiness.notes.map((n) => `- ${n}`),
  ].join("\n");

  const checklistMd = [
    "# Claude Review Checklists",
    "",
    "- [ ] Architecture review complete",
    "- [ ] Security review complete",
    "- [ ] Performance review complete",
    "- [ ] Scalability review complete",
    "- [ ] Tech debt review complete",
    "- [ ] Sprint critiques complete",
    "- [ ] Production readiness scored",
    "- [ ] No implementation code generated",
  ].join("\n");

  const memoryMd = [
    "# Claude Memory",
    "",
    "Principal Engineer role: validate quality, never implement.",
    `Project: ${startupName}`,
    `Modules: ${spec.modules.length}`,
    `Spec readiness: ${spec.readiness.overall}`,
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "claude-package",
      type: "folder",
      path: "claude-package",
      generator: "claude",
      phase: "PH-CLAUDE",
      folderMode: "merge",
    },
    {
      name: "SPRINT_REVIEWS",
      type: "folder",
      path: "claude-package/SPRINT_REVIEWS",
      generator: "claude",
      phase: "PH-CLAUDE",
      folderMode: "merge",
    },
    {
      name: "MEMORY",
      type: "folder",
      path: "claude-package/MEMORY",
      generator: "claude",
      phase: "PH-CLAUDE",
      folderMode: "merge",
    },
    {
      name: "CHECKLISTS",
      type: "folder",
      path: "claude-package/CHECKLISTS",
      generator: "claude",
      phase: "PH-CLAUDE",
      folderMode: "merge",
    },
    md(
      "ARCHITECTURE_REVIEW.md",
      "claude-package/ARCHITECTURE_REVIEW.md",
      sectionMd(arch),
    ),
    md("SECURITY.md", "claude-package/SECURITY.md", sectionMd(sec)),
    md("PERFORMANCE.md", "claude-package/PERFORMANCE.md", sectionMd(perf)),
    md("RISKS.md", "claude-package/RISKS.md", risksMd),
    md("TECH_DEBT.md", "claude-package/TECH_DEBT.md", sectionMd(debt)),
    md("REFACTORING.md", "claude-package/REFACTORING.md", refactorMd),
    md(
      "PRODUCTION_READINESS.md",
      "claude-package/PRODUCTION_READINESS.md",
      prodMd,
    ),
    md("MEMORY/README.md", "claude-package/MEMORY/README.md", memoryMd),
    md(
      "CHECKLISTS/review.md",
      "claude-package/CHECKLISTS/review.md",
      checklistMd,
    ),
    ...sprintCritiques.map((s) =>
      md(
        `${s.id}.md`,
        `claude-package/SPRINT_REVIEWS/${s.id}.md`,
        [`# Sprint Critique — ${s.phaseName}`, "", ...s.critique.map((c) => `- ${c}`)].join(
          "\n",
        ),
      ),
    ),
    {
      name: "claude-package.json",
      type: "configuration",
      path: "claude-package/claude-package.json",
      generator: "claude",
      phase: "PH-CLAUDE",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.claude_principal_review",
          startupName,
          reviewCount: reviews.length,
          productionReadiness: productionReadiness.score,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-CLAUDE",
    generator: "claude",
    instructions,
  });
}

function sectionMd(r: ClaudeReviewSection): string {
  return [
    `# ${r.title}`,
    "",
    `Score: **${r.score}**`,
    "",
    "## Findings",
    ...r.findings.map((f) => `- ${f}`),
    "",
    "## Risks",
    ...r.risks.map((f) => `- ${f}`),
    "",
    "## Recommendations",
    ...r.recommendations.map((f) => `- ${f}`),
  ].join("\n");
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "claude",
    phase: "PH-CLAUDE",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Claude Package produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
