import { ingestProjectKnowledge } from "../ingest";
import { mergeIntoMemory, projectCount } from "../store";
import { detectPatterns } from "../patterns";
import { detectDuplicates } from "../duplicates";
import { buildReusableBlocks } from "../reusable-blocks";
import {
  buildArchitectureLibrary,
  buildDecisionLibrary,
  buildExperienceHints,
  buildInsights,
} from "../recommendations";
import { buildEngineeringGraph } from "../engineering-graph";
import { searchKnowledge } from "../search";
import type {
  GlobalMemoryStore,
  KnowledgeGraphInputs,
  KnowledgeGraphSnapshot,
} from "../types";

export function assembleKnowledgeGraph(input: KnowledgeGraphInputs): {
  snapshot: KnowledgeGraphSnapshot;
  nextMemory: GlobalMemoryStore;
} {
  const ingested = ingestProjectKnowledge(input);
  const nextMemory = mergeIntoMemory(input.globalMemory, ingested);

  const patterns = detectPatterns(nextMemory);
  const duplicates = detectDuplicates({
    store: nextMemory,
    currentProjectId: input.projectId,
  });
  const reusableBlocks = buildReusableBlocks(nextMemory);
  const architectureLibrary = buildArchitectureLibrary(patterns);
  const decisionLibrary = buildDecisionLibrary(nextMemory);
  const experienceHints = buildExperienceHints({
    store: nextMemory,
    currentProjectId: input.projectId,
    currentSprintName:
      input.cursorPackage?.sprints.find(
        (s) => s.id === input.cursorPackage?.recovery.currentSprintId,
      )?.name ?? null,
  });
  const engineeringGraph = buildEngineeringGraph(input.projectSpecification);
  const searchIndex = searchKnowledge(
    nextMemory,
    input.searchQuery ?? "",
  );
  const insights = buildInsights({
    patterns,
    duplicates,
    architecture: architectureLibrary,
  });

  // Prefer current project nodes in snapshot view, but include global stats
  const projectNodes = nextMemory.nodes.filter(
    (n) => n.projectId === input.projectId || n.kind === "pattern",
  );
  const projectEdges = nextMemory.edges.filter(
    (e) => e.projectId === input.projectId || e.projectId === null,
  );

  const snapshot: KnowledgeGraphSnapshot = {
    nodes: projectNodes.length ? projectNodes : nextMemory.nodes.slice(0, 200),
    edges: projectEdges.length ? projectEdges : nextMemory.edges.slice(0, 200),
    patterns,
    duplicates,
    reusableBlocks,
    architectureLibrary,
    decisionLibrary,
    experienceHints,
    engineeringGraph,
    searchIndex,
    insights,
    stats: {
      nodeCount: nextMemory.nodes.length,
      edgeCount: nextMemory.edges.length,
      projectCount: projectCount(nextMemory),
      patternCount: patterns.length,
      blockCount: reusableBlocks.length,
    },
  };

  return { snapshot, nextMemory };
}
