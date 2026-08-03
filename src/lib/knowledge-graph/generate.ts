import {
  createArtifactsViaUag,
  exportArtifacts,
  type ArtifactInstruction,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import { assembleKnowledgeGraph } from "./assemble";
import type {
  GlobalMemoryStore,
  KnowledgeGraphInputs,
  KnowledgeGraphPayload,
  KnowledgeGraphSnapshot,
} from "./types";

const BANNED = [
  /from\s+["']react["']/i,
  /useState\s*\(/i,
  /CREATE\s+TABLE/i,
  /model\s+\w+\s*\{/,
  /export\s+default\s+function\s+\w+/i,
];

export function generateKnowledgeGraph(input: KnowledgeGraphInputs): {
  package: Omit<
    KnowledgeGraphPayload,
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
  nextMemory: GlobalMemoryStore;
  uagErrors: string[];
} {
  const { snapshot, nextMemory } = assembleKnowledgeGraph(input);
  const viaUag = buildArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    snapshot,
  });
  assertNoImpl(viaUag.artifacts.map((a) => a.content ?? "").join("\n"));

  return {
    package: {
      projectId: input.projectId,
      startupName: input.startupName,
      projectSpecificationId: input.projectSpecification?.id ?? null,
      projectSpecificationVersion: input.projectSpecification?.version ?? null,
      memoryVersion: nextMemory.version,
      snapshot,
      artifacts: viaUag.artifacts,
    },
    nextMemory,
    uagErrors: viaUag.errors,
  };
}

export function exportKnowledgeGraphArtifacts(
  payload: KnowledgeGraphPayload,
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
      phase: "PH-MEMORY",
      generator: "documentation",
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
      dependencies: payload.snapshot.edges.slice(0, 100).map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
}

function buildArtifacts(input: {
  projectId: string;
  startupName: string;
  snapshot: KnowledgeGraphSnapshot;
}) {
  const { startupName, snapshot } = input;

  const readme = [
    `# Knowledge Graph — ${startupName}`,
    "",
    "Persistent AI memory across projects. Improves recommendations — does not generate application code.",
    "",
    `Nodes: ${snapshot.stats.nodeCount}`,
    `Edges: ${snapshot.stats.edgeCount}`,
    `Projects remembered: ${snapshot.stats.projectCount}`,
    `Patterns: ${snapshot.stats.patternCount}`,
    `Reusable blocks: ${snapshot.stats.blockCount}`,
  ].join("\n");

  const patternsMd = [
    "# Patterns",
    "",
    ...snapshot.patterns.map(
      (p) =>
        `- **${p.name}** (${p.category}) ×${p.occurrences} · success ${p.successRate}% — ${p.recommendation}`,
    ),
  ].join("\n");

  const blocksMd = [
    "# Reusable Modules",
    "",
    ...snapshot.reusableBlocks.map(
      (b) =>
        `- **${b.name}** — used ${b.usageCount}× across ${b.projectIds.length} projects · success ${b.successRate}%`,
    ),
  ].join("\n");

  const memoryMd = [
    "# AI Memory",
    "",
    ...snapshot.experienceHints.slice(0, 30).map(
      (h) =>
        `- [${h.severity}] ${h.pastFailure} → Prevent: ${h.prevention}`,
    ),
  ].join("\n");

  const historyMd = [
    "# Project History (nodes)",
    "",
    ...snapshot.nodes.slice(0, 80).map(
      (n) =>
        `- [${n.kind}] ${n.label}${n.projectName ? ` · ${n.projectName}` : ""}`,
    ),
  ].join("\n");

  const archMd = [
    "# Architecture Library",
    "",
    ...snapshot.architectureLibrary.map(
      (a) =>
        `- **${a.pattern}** — ${a.projectCount} projects · ${a.successRate}% — ${a.recommendation}`,
    ),
  ].join("\n");

  const decisionsMd = [
    "# Decision Library",
    "",
    ...snapshot.decisionLibrary.map(
      (d) => `- [${d.kind}] ${d.label} (${d.projectName ?? "global"})`,
    ),
  ].join("\n");

  const graphMd = [
    "# Engineering Graph",
    "",
    "```mermaid",
    snapshot.engineeringGraph.mermaid,
    "```",
    "",
    ...snapshot.engineeringGraph.edges.slice(0, 40).map(
      (e) => `- ${e.from} → ${e.to} (${e.reason})`,
    ),
  ].join("\n");

  const searchMd = [
    "# Engineering Search Index",
    "",
    ...snapshot.searchIndex.slice(0, 40).map(
      (h) => `- ${h.label} [${h.kind}] score=${h.score} — ${h.snippet}`,
    ),
  ].join("\n");

  const insightsMd = [
    "# Insights",
    "",
    ...snapshot.insights.map((i) => `- **${i.title}** — ${i.detail}`),
    "",
    "## Duplicates",
    ...snapshot.duplicates.slice(0, 20).map(
      (d) =>
        `- ${d.moduleLabel} ≈ ${d.matchProjectName} (${d.similarity}%) — ${d.suggestion}`,
    ),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "knowledge-graph",
      type: "folder",
      path: "knowledge-graph",
      generator: "documentation",
      phase: "PH-MEMORY",
      folderMode: "merge",
    },
    md("README.md", "knowledge-graph/README.md", readme),
    md("patterns.md", "knowledge-graph/patterns.md", patternsMd),
    md("reusable-modules.md", "knowledge-graph/reusable-modules.md", blocksMd),
    md("ai-memory.md", "knowledge-graph/ai-memory.md", memoryMd),
    md("project-history.md", "knowledge-graph/project-history.md", historyMd),
    md("architecture-library.md", "knowledge-graph/architecture-library.md", archMd),
    md("decision-library.md", "knowledge-graph/decision-library.md", decisionsMd),
    md("engineering-graph.md", "knowledge-graph/engineering-graph.md", graphMd),
    md("engineering-search.md", "knowledge-graph/engineering-search.md", searchMd),
    md("insights.md", "knowledge-graph/insights.md", insightsMd),
    {
      name: "knowledge-graph.json",
      type: "configuration",
      path: "knowledge-graph/knowledge-graph.json",
      generator: "documentation",
      phase: "PH-MEMORY",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.ai_memory_knowledge_graph",
          startupName,
          stats: snapshot.stats,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-MEMORY",
    generator: "documentation",
    instructions,
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-MEMORY",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function assertNoImpl(blob: string) {
  for (const re of BANNED) {
    if (re.test(blob)) {
      throw new Error(
        `Knowledge Graph produced banned implementation pattern: ${re.source}`,
      );
    }
  }
}
