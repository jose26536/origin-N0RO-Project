import type { ProjectSpecification } from "@/lib/project-assembly";
import type { CursorMemoryFile, CursorSprint } from "../types";

/** AI guidance under .cursor/ — not Cursor IDE settings. */
export function buildCursorMemory(input: {
  startupName: string;
  specification: ProjectSpecification;
  sprints: CursorSprint[];
}): CursorMemoryFile[] {
  const { startupName, specification, sprints } = input;
  return [
    {
      path: "cursor-package/.cursor/rules/README.md",
      purpose: "Index of AI guidance rules",
      body: [
        `# Cursor Rules — ${startupName}`,
        "",
        "These files guide the AI. They are not IDE settings.",
        "",
        "- architecture/",
        "- context/",
        "- ignore/",
      ].join("\n"),
    },
    {
      path: "cursor-package/.cursor/rules/architecture/layers.md",
      purpose: "Layer rules",
      body: [
        "# Architecture Rules",
        "",
        specification.architecture.summary,
        "",
        ...specification.architecture.layers.map(
          (l) =>
            `## ${l.name}\n\n${l.responsibilities.map((r) => `- ${r}`).join("\n")}`,
        ),
        "",
        "```mermaid",
        specification.architecture.mermaid,
        "```",
      ].join("\n"),
    },
    {
      path: "cursor-package/.cursor/rules/architecture/protected-modules.md",
      purpose: "Protected modules",
      body: [
        "# Protected Modules",
        "",
        "Do not modify upstream N0RO engines or regenerate packages.",
        "Implement only within project/ boundaries for the current sprint.",
        "Never read Engineering Brain, Requirements, or Blueprint — use Project Specification only.",
      ].join("\n"),
    },
    {
      path: "cursor-package/.cursor/rules/context/project.md",
      purpose: "Project context summary",
      body: [
        `# Context — ${startupName}`,
        "",
        "## Vision",
        specification.overview.vision,
        "",
        "## Business Scope",
        specification.overview.businessScope,
        "",
        "## System Scope",
        specification.overview.systemScope,
      ].join("\n"),
    },
    {
      path: "cursor-package/.cursor/rules/context/sprints.md",
      purpose: "Sprint index",
      body: [
        "# Sprint Index",
        "",
        ...sprints.map(
          (s) =>
            `- ${s.id}: ${s.name} (depends: ${s.dependsOn.join(", ") || "none"} → next: ${s.nextSprintId ?? "end"})`,
        ),
      ].join("\n"),
    },
    {
      path: "cursor-package/.cursor/ignore/README.md",
      purpose: "Paths the AI should not treat as implementation targets from this package",
      body: [
        "# Ignore Guidance",
        "",
        "Do not edit as part of Cursor Package execution:",
        "",
        "- src/lib/engineering/**",
        "- src/lib/requirements/**",
        "- src/lib/brain/**",
        "- src/lib/domain-model/**",
        "- prisma/schema.prisma (unless a sprint explicitly owns a migration task grounded in Project Specification)",
        "- Regenerating any N0RO package JSON sessions",
      ].join("\n"),
    },
  ];
}
