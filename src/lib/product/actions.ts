"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { getControlCenterOverview } from "@/lib/control-center/actions";
import { getExecutionOsOverview } from "@/lib/execution-os/actions";
import { getAiFactoryOverview } from "@/lib/ai-factory/actions";
import { getKnowledgeGraphOverview } from "@/lib/knowledge-graph/actions";
import { getProductionFactoryOverview } from "@/lib/production-factory/actions";
import { getRequirementsOverview } from "@/lib/actions/requirements";
import { getDomainModelOverview } from "@/lib/actions/domain-model";
import { getUseCasesOverview } from "@/lib/actions/use-cases";
import { buildLiveOsOverview, type LiveOsInputs } from "./build-live-os";
import { filterLiveSearch } from "./search";
import type { LiveOsOverview, LiveSearchHit } from "./types";

async function latestSession(
  finder: () => Promise<{ status: string; version: number } | null>,
) {
  try {
    return await finder();
  } catch {
    return null;
  }
}

export async function getLiveOsOverview(
  projectId: string,
): Promise<LiveOsOverview | null> {
  await requireCustomerBrainMode("command_center", projectId);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, status: true, startupName: true },
  });
  if (!project) return null;

  const [
    cc,
    eos,
    af,
    kg,
    pf,
    req,
    domain,
    useCases,
    engineeringSession,
    implementationSession,
  ] = await Promise.all([
    getControlCenterOverview(projectId).catch(() => null),
    getExecutionOsOverview(projectId).catch(() => null),
    getAiFactoryOverview(projectId).catch(() => null),
    getKnowledgeGraphOverview(projectId).catch(() => null),
    getProductionFactoryOverview(projectId).catch(() => null),
    getRequirementsOverview(projectId).catch(() => null),
    getDomainModelOverview(projectId).catch(() => null),
    getUseCasesOverview(projectId).catch(() => null),
    latestSession(() =>
      prisma.engineeringSession.findFirst({
        where: { projectId, status: { not: "archived" } },
        orderBy: { version: "desc" },
        select: { status: true, version: true },
      }),
    ),
    latestSession(() =>
      prisma.implementationFactorySession.findFirst({
        where: { projectId, status: { not: "archived" } },
        orderBy: { version: "desc" },
        select: { status: true, version: true },
      }),
    ),
  ]);

  const startupName =
    project.startupName ||
    cc?.startupName ||
    eos?.startupName ||
    af?.startupName ||
    "Untitled project";

  const requirementsLabels =
    req?.current?.functional?.slice(0, 40).map((r) => r.title) ?? [];
  const entityLabels =
    domain?.current?.entities?.slice(0, 40).map((e) => e.name) ?? [];
  const useCaseLabels =
    useCases?.current?.useCases?.slice(0, 40).map((u) => u.name) ?? [];

  const input: LiveOsInputs = {
    projectId,
    startupName,
    projectStatus: project.status,
    sessions: {
      requirements: req?.current
        ? { status: req.current.status, version: req.current.version }
        : req?.history[0]
          ? { status: req.history[0].status, version: req.history[0].version }
          : null,
      domain: domain?.current
        ? { status: domain.current.status, version: domain.current.version }
        : domain?.history[0]
          ? {
              status: domain.history[0].status,
              version: domain.history[0].version,
            }
          : null,
      engineering: engineeringSession,
      aiFactory: af?.current
        ? { status: af.current.status, version: af.current.version }
        : af?.history[0]
          ? { status: af.history[0].status, version: af.history[0].version }
          : null,
      implementation: implementationSession,
      production: pf?.current
        ? { status: pf.current.status, version: pf.current.version }
        : pf?.history[0]
          ? { status: pf.history[0].status, version: pf.history[0].version }
          : null,
      controlCenter: cc?.current
        ? { status: cc.current.status, version: cc.current.version }
        : cc?.history[0]
          ? { status: cc.history[0].status, version: cc.history[0].version }
          : null,
      executionOs: eos?.current
        ? { status: eos.current.status, version: eos.current.version }
        : eos?.history[0]
          ? { status: eos.history[0].status, version: eos.history[0].version }
          : null,
      knowledgeGraph: kg?.current
        ? { status: kg.current.status, version: kg.current.version }
        : kg?.history[0]
          ? { status: kg.history[0].status, version: kg.history[0].version }
          : null,
    },
    controlCenter: cc
      ? {
          blockingIssues: cc.blockingIssues,
          snapshot: cc.current?.snapshot ?? null,
          history: cc.current?.history ?? [],
        }
      : null,
    executionOs: eos
      ? {
          blockingIssues: eos.blockingIssues,
          snapshot: eos.current?.snapshot ?? null,
          history: eos.current?.history ?? [],
        }
      : null,
    aiFactory: af
      ? {
          blockingIssues: af.blockingIssues,
          softWarnings: af.softWarnings,
          snapshot: af.current?.snapshot ?? null,
          history: af.current?.history ?? [],
        }
      : null,
    production: pf
      ? {
          blockingIssues: pf.blockingIssues,
          snapshot: pf.current?.snapshot ?? null,
          history: pf.current?.history ?? [],
        }
      : null,
    knowledge: kg
      ? {
          blockingIssues: kg.blockingIssues,
          memoryStats: kg.memoryStats,
          snapshot: kg.current?.snapshot ?? null,
          history: kg.current?.history ?? [],
        }
      : null,
    requirementsLabels,
    entityLabels,
    useCaseLabels,
  };

  return buildLiveOsOverview(input);
}

export async function searchLiveOs(
  projectId: string,
  query: string,
): Promise<LiveSearchHit[]> {
  const overview = await getLiveOsOverview(projectId);
  if (!overview) return [];
  return filterLiveSearch(overview.searchIndex, query);
}
