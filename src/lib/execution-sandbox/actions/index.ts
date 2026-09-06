"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applySandboxExport,
  createSandboxSession,
  emptyTrustStore,
  type SandboxOverview,
  type SandboxPayload,
  type SandboxStatus,
  type TrustStore,
} from "@/lib/execution-sandbox";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("execution_sandbox", projectId);
  return loadBlueprintUnchecked(projectId);
}


const TRUST_ID = "global";

function parseSession(raw: string): SandboxPayload {
  return JSON.parse(raw) as SandboxPayload;
}

function parseTrust(raw: string): TrustStore {
  return JSON.parse(raw) as TrustStore;
}

async function loadTrust(): Promise<TrustStore> {
  const row = await prisma.workerTrustStore.findUnique({
    where: { id: TRUST_ID },
  });
  if (!row) return emptyTrustStore();
  return parseTrust(row.payload);
}

async function saveTrust(store: TrustStore): Promise<void> {
  await prisma.workerTrustStore.upsert({
    where: { id: TRUST_ID },
    create: {
      id: TRUST_ID,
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
  const buildPlan = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const engineering = await prisma.engineeringSession.findFirst({
    where: { projectId, status: { in: ["approved", "completed"] } },
    orderBy: { version: "desc" },
  });
  const requirements = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const useCases = await prisma.useCasesPackage.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const domainModel = await prisma.domainModelPackage.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const backend = await prisma.backendPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const database = await prisma.databasePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const api = await prisma.apiPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const frontend = await prisma.frontendPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const qa = await prisma.qaPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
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
  const orchestrator = await prisma.packageOrchestratorSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });
  const controlCenter = await prisma.controlCenterSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const executionOs = await prisma.executionOsSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });
  const knowledgeGraph = await prisma.knowledgeGraphSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    executionOs: Boolean(executionOs),
    cursorPackage: Boolean(cursor),
    claudePackage: Boolean(claude),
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
    buildPlan,
    engineering,
    requirements,
    useCases,
    domainModel,
    backend,
    database,
    api,
    frontend,
    qa,
    cursor,
    claude,
    github,
    orchestrator,
    controlCenter,
    executionOs,
    knowledgeGraph,
  };
}

export async function getSandboxOverview(
  projectId: string,
): Promise<SandboxOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const trust = await loadTrust();
  const rows = await prisma.executionSandboxSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    rows[0] ??
    null;

  const avgTrust =
    trust.scores.length === 0
      ? 0
      : Math.round(
          trust.scores.reduce((a, s) => a + s.trustScore, 0) /
            trust.scores.length,
        );

  return {
    projectId,
    startupName: blueprint.startupName,
    prerequisites: prereq.prerequisites,
    blockingIssues: prereq.blockingIssues,
    current: currentRow ? parseSession(currentRow.payload) : null,
    trustStats: {
      version: trust.version,
      workerCount: trust.scores.length,
      avgTrust,
    },
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as SandboxStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function refreshSandbox(
  projectId: string,
): Promise<SandboxPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Sandbox blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  if (!prereq.approvedSpec || !prereq.approvedUag) {
    throw new Error("Approved Project Specification required.");
  }

  const trustStore = await loadTrust();
  const latest = await prisma.executionSandboxSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();

  const { session, nextTrust } = createSandboxSession({
    id,
    version,
    previous: latest ? parseSession(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        prereq.approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      buildPlan: prereq.buildPlan
        ? (JSON.parse(prereq.buildPlan.payload) as BuildPlanPayload)
        : null,
      engineeringSession: prereq.engineering
        ? (JSON.parse(prereq.engineering.payload) as EngineeringSessionPayload)
        : null,
      requirements: prereq.requirements
        ? (JSON.parse(prereq.requirements.payload) as RequirementsPackagePayload)
        : null,
      useCases: prereq.useCases
        ? (JSON.parse(prereq.useCases.payload) as UseCasesPackagePayload)
        : null,
      domainModel: prereq.domainModel
        ? (JSON.parse(prereq.domainModel.payload) as DomainModelPackagePayload)
        : null,
      backendPackage: prereq.backend
        ? (JSON.parse(prereq.backend.payload) as BackendPackagePayload)
        : null,
      databasePackage: prereq.database
        ? (JSON.parse(prereq.database.payload) as DatabasePackagePayload)
        : null,
      apiPackage: prereq.api
        ? (JSON.parse(prereq.api.payload) as ApiPackagePayload)
        : null,
      frontendPackage: prereq.frontend
        ? (JSON.parse(prereq.frontend.payload) as FrontendPackagePayload)
        : null,
      qaPackage: prereq.qa
        ? (JSON.parse(prereq.qa.payload) as QaPackagePayload)
        : null,
      cursorPackage: prereq.cursor
        ? (JSON.parse(prereq.cursor.payload) as CursorPackagePayload)
        : null,
      claudePackage: prereq.claude
        ? (JSON.parse(prereq.claude.payload) as ClaudePackagePayload)
        : null,
      githubPackage: prereq.github
        ? (JSON.parse(prereq.github.payload) as GitHubPackagePayload)
        : null,
      orchestrator: prereq.orchestrator
        ? (JSON.parse(prereq.orchestrator.payload) as OrchestratorPayload)
        : null,
      controlCenter: prereq.controlCenter
        ? (JSON.parse(prereq.controlCenter.payload) as ControlCenterPayload)
        : null,
      executionOs: prereq.executionOs
        ? (JSON.parse(prereq.executionOs.payload) as ExecutionOsPayload)
        : null,
      knowledgeGraph: prereq.knowledgeGraph
        ? (JSON.parse(prereq.knowledgeGraph.payload) as KnowledgeGraphPayload)
        : null,
      previousSandbox: latest ? parseSession(latest.payload) : null,
      trustStore,
      uagSessionId: prereq.approvedUag.id,
      uagSessionVersion: prereq.approvedUag.version,
    },
  });

  await saveTrust(nextTrust);

  if (latest && latest.status !== "archived") {
    await prisma.executionSandboxSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.executionSandboxSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: prereq.approvedUag.id,
      uagSessionVersion: prereq.approvedUag.version,
      projectSpecificationId: prereq.approvedSpec.id,
      projectSpecificationVersion: prereq.approvedSpec.version,
      trustVersion: nextTrust.version,
      payload: JSON.stringify(session),
      approvedAt: session.approvedAt ? new Date(session.approvedAt) : null,
    },
  });

  return session;
}

export async function exportSandboxSession(
  sessionId: string,
  format: ExportFormat,
): Promise<SandboxPayload | null> {
  const row = await prisma.executionSandboxSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("execution_sandbox", row.projectId);
  const next = applySandboxExport(parseSession(row.payload), format);
  await prisma.executionSandboxSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}
