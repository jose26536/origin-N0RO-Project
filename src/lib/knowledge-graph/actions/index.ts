"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyKnowledgeGraphExport,
  createKnowledgeGraphSession,
  emptyMemoryStore,
  searchKnowledge,
  type GlobalMemoryStore,
  type KnowledgeGraphOverview,
  type KnowledgeGraphPayload,
  type KnowledgeGraphStatus,
  type SearchHit,
} from "@/lib/knowledge-graph";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("knowledge_graph", projectId);
  return loadBlueprintUnchecked(projectId);
}


const MEMORY_ID = "global";

function parseSession(raw: string): KnowledgeGraphPayload {
  return JSON.parse(raw) as KnowledgeGraphPayload;
}

function parseMemory(raw: string): GlobalMemoryStore {
  return JSON.parse(raw) as GlobalMemoryStore;
}

async function loadGlobalMemory(): Promise<GlobalMemoryStore> {
  const row = await prisma.knowledgeMemoryStore.findUnique({
    where: { id: MEMORY_ID },
  });
  if (!row) return emptyMemoryStore();
  return parseMemory(row.payload);
}

async function saveGlobalMemory(store: GlobalMemoryStore): Promise<void> {
  await prisma.knowledgeMemoryStore.upsert({
    where: { id: MEMORY_ID },
    create: {
      id: MEMORY_ID,
      version: store.version,
      payload: JSON.stringify(store),
    },
    update: {
      version: store.version,
      payload: JSON.stringify(store),
    },
  });
}

async function loadPrerequisites(projectId: string) {
  const approvedSpec = await prisma.projectAssemblySession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedUag = await prisma.universalArtifactSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const engineering = await prisma.engineeringSession.findFirst({
    where: { projectId, status: { in: ["approved", "completed"] } },
    orderBy: { version: "desc" },
  });
  const cursor = await prisma.cursorPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const claude = await prisma.claudePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const github = await prisma.githubPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const controlCenter = await prisma.controlCenterSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const orchestrator = await prisma.packageOrchestratorSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    engineering: Boolean(engineering),
    cursorPackage: Boolean(cursor),
    claudePackage: Boolean(claude),
    githubPackage: Boolean(github),
    controlCenter: Boolean(controlCenter),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");

  return {
    prerequisites,
    blockingIssues,
    approvedSpec,
    approvedUag,
    engineering,
    cursor,
    claude,
    github,
    controlCenter,
    orchestrator,
  };
}

export async function getKnowledgeGraphOverview(
  projectId: string,
): Promise<KnowledgeGraphOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const memory = await loadGlobalMemory();
  const rows = await prisma.knowledgeGraphSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    rows[0] ??
    null;

  const projectIds = new Set(
    memory.nodes.filter((n) => n.kind === "project").map((n) => n.projectId),
  );

  return {
    projectId,
    startupName: blueprint.startupName,
    prerequisites: prereq.prerequisites,
    blockingIssues: prereq.blockingIssues,
    current: currentRow ? parseSession(currentRow.payload) : null,
    memoryStats: {
      version: memory.version,
      nodeCount: memory.nodes.length,
      edgeCount: memory.edges.length,
      projectCount: projectIds.size,
    },
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as KnowledgeGraphStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function refreshKnowledgeGraph(
  projectId: string,
): Promise<KnowledgeGraphPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Knowledge Graph blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const {
    approvedSpec,
    approvedUag,
    engineering,
    cursor,
    claude,
    github,
    controlCenter,
    orchestrator,
  } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required.");
  }

  const globalMemory = await loadGlobalMemory();
  const latest = await prisma.knowledgeGraphSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();

  const { session, nextMemory } = createKnowledgeGraphSession({
    id,
    version,
    previous: latest ? parseSession(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      engineeringSession: engineering
        ? (JSON.parse(engineering.payload) as EngineeringSessionPayload)
        : null,
      cursorPackage: cursor
        ? (JSON.parse(cursor.payload) as CursorPackagePayload)
        : null,
      claudePackage: claude
        ? (JSON.parse(claude.payload) as ClaudePackagePayload)
        : null,
      githubPackage: github
        ? (JSON.parse(github.payload) as GitHubPackagePayload)
        : null,
      controlCenter: controlCenter
        ? (JSON.parse(controlCenter.payload) as ControlCenterPayload)
        : null,
      orchestrator: orchestrator
        ? (JSON.parse(orchestrator.payload) as OrchestratorPayload)
        : null,
      globalMemory,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  await saveGlobalMemory(nextMemory);

  if (latest && latest.status !== "archived") {
    await prisma.knowledgeGraphSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.knowledgeGraphSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      projectSpecificationId: approvedSpec.id,
      projectSpecificationVersion: approvedSpec.version,
      memoryVersion: nextMemory.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportKnowledgeGraphSession(
  sessionId: string,
  format: ExportFormat,
): Promise<KnowledgeGraphPayload | null> {
  const row = await prisma.knowledgeGraphSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("knowledge_graph", row.projectId);
  const next = applyKnowledgeGraphExport(parseSession(row.payload), format);
  await prisma.knowledgeGraphSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function searchKnowledgeGraph(
  query: string,
): Promise<SearchHit[]> {
  const memory = await loadGlobalMemory();
  return searchKnowledge(memory, query);
}
