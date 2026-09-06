"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { getIntelligence } from "@/lib/actions/intelligence";
import {
  applyArbitration,
  createDraftDecisionSet,
  type EngineeringBrainOverview,
  type EngineeringDecisionRecord,
  type EngineeringDecisionSetPayload,
} from "@/lib/engineering-brain";
import { ARCHITECTS } from "@/lib/engineering-brain/types";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("engineering", projectId);
  return loadBlueprintUnchecked(projectId);
}


function mapSet(
  row: {
    id: string;
    projectId: string;
    version: number;
    status: string;
    blueprintVersion: string;
    intelligenceVersion: string;
    arbitrationJson: string | null;
    createdAt: Date;
    updatedAt: Date;
    approvedAt: Date | null;
    decisions: Array<{
      id: string;
      architectId: string;
      architect: string;
      decision: string | null;
      optionsConsidered: string;
      rationale: string;
      blueprintVersion: string;
      intelligenceVersion: string;
      status: string;
      supersedesId: string | null;
      createdAt: Date;
    }>;
  },
): EngineeringDecisionSetPayload {
  let arbitration = null;
  if (row.arbitrationJson) {
    try {
      arbitration = JSON.parse(row.arbitrationJson);
    } catch {
      arbitration = null;
    }
  }

  return {
    id: row.id,
    projectId: row.projectId,
    version: row.version,
    status: row.status as EngineeringDecisionSetPayload["status"],
    blueprintVersion: row.blueprintVersion,
    intelligenceVersion: row.intelligenceVersion,
    arbitration,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    decisions: row.decisions.map(
      (d): EngineeringDecisionRecord => ({
        id: d.id,
        architectId: d.architectId,
        architect: d.architect,
        decision: d.decision,
        optionsConsidered: JSON.parse(d.optionsConsidered) as string[],
        rationale: d.rationale,
        blueprintVersion: d.blueprintVersion,
        intelligenceVersion: d.intelligenceVersion,
        status: d.status as EngineeringDecisionRecord["status"],
        createdAt: d.createdAt.toISOString(),
        supersedes: d.supersedesId,
      }),
    ),
  };
}

async function loadSet(id: string) {
  return prisma.engineeringDecisionSet.findUnique({
    where: { id },
    include: { decisions: { orderBy: { architect: "asc" } } },
  });
}

export async function getEngineeringBrain(
  projectId: string,
): Promise<EngineeringBrainOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const sets = await prisma.engineeringDecisionSet.findMany({
    where: { projectId },
    include: { decisions: { orderBy: { architect: "asc" } } },
    orderBy: { version: "desc" },
  });

  const currentRow =
    sets.find((s) => s.status !== "superseded") ?? sets[0] ?? null;

  return {
    projectId,
    startupName: blueprint.startupName,
    current: currentRow ? mapSet(currentRow) : null,
    history: sets.map((s) => ({
      id: s.id,
      version: s.version,
      status: s.status as EngineeringDecisionSetPayload["status"],
      createdAt: s.createdAt.toISOString(),
      approvedAt: s.approvedAt?.toISOString() ?? null,
    })),
    architects: ARCHITECTS,
  };
}

export async function createEngineeringDecisionSet(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<EngineeringDecisionSetPayload | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const intelligence = await getIntelligence(projectId);

  const latest = await prisma.engineeringDecisionSet.findFirst({
    where: { projectId },
    include: { decisions: true },
    orderBy: { version: "desc" },
  });

  if (
    !options?.forceNew &&
    latest &&
    latest.status !== "superseded" &&
    latest.status !== "approved"
  ) {
    return mapSet(latest);
  }

  if (latest && latest.status !== "superseded") {
    await prisma.engineeringDecisionSet.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const draft = createDraftDecisionSet({
    id,
    projectId,
    version,
    blueprint,
    intelligence,
    previousDecisions: latest ? mapSet(latest).decisions : undefined,
  });

  await prisma.engineeringDecisionSet.create({
    data: {
      id: draft.id,
      projectId,
      version: draft.version,
      status: draft.status,
      blueprintVersion: draft.blueprintVersion,
      intelligenceVersion: draft.intelligenceVersion,
      decisions: {
        create: draft.decisions.map((d) => ({
          id: d.id,
          architectId: d.architectId,
          architect: d.architect,
          decision: d.decision,
          optionsConsidered: JSON.stringify(d.optionsConsidered),
          rationale: d.rationale,
          blueprintVersion: d.blueprintVersion,
          intelligenceVersion: d.intelligenceVersion,
          status: d.status,
          supersedesId: d.supersedes,
        })),
      },
    },
  });

  const created = await loadSet(draft.id);
  return created ? mapSet(created) : null;
}

export async function runEngineeringArbitration(
  decisionSetId: string,
): Promise<EngineeringDecisionSetPayload | null> {
  const row = await loadSet(decisionSetId);
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "approved" || row.status === "superseded") {
    return mapSet(row);
  }

  const next = applyArbitration(mapSet(row));

  await prisma.engineeringDecisionSet.update({
    where: { id: decisionSetId },
    data: {
      status: next.status,
      arbitrationJson: JSON.stringify(next.arbitration),
    },
  });

  const updated = await loadSet(decisionSetId);
  return updated ? mapSet(updated) : null;
}

export async function approveEngineeringDecisionSet(
  decisionSetId: string,
): Promise<EngineeringDecisionSetPayload | null> {
  const row = await loadSet(decisionSetId);
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);

  let payload = mapSet(row);
  if (!payload.arbitration) {
    payload = applyArbitration(payload);
  }

  if (!payload.arbitration?.readyForApproval) {
    throw new Error(
      "Decision set cannot be approved until all architects decide and blocking conflicts are cleared.",
    );
  }

  await prisma.engineeringDecisionSet.updateMany({
    where: {
      projectId: row.projectId,
      status: "approved",
      NOT: { id: decisionSetId },
    },
    data: { status: "superseded" },
  });

  await prisma.engineeringDecisionSet.update({
    where: { id: decisionSetId },
    data: {
      status: "approved",
      approvedAt: new Date(),
      arbitrationJson: JSON.stringify(payload.arbitration),
    },
  });

  await prisma.engineeringDecision.updateMany({
    where: { decisionSetId },
    data: { status: "approved" },
  });

  const updated = await loadSet(decisionSetId);
  return updated ? mapSet(updated) : null;
}

/**
 * SPRINT_01: specialists are not yet implemented.
 * This records a decision only for scaffolding/tests — later sprints own real architects.
 * Kept internal-facing for Core completeness of the decision record shape.
 */
export async function recordArchitectDecision(input: {
  decisionSetId: string;
  architectId: string;
  decision: string;
  rationale: string;
}): Promise<EngineeringDecisionSetPayload | null> {
  const row = await loadSet(input.decisionSetId);
  if (!row || row.status === "approved" || row.status === "superseded") {
    if (row) await requireCustomerBrainMode("engineering", row.projectId);
    return row ? mapSet(row) : null;
  }
  await requireCustomerBrainMode("engineering", row.projectId);

  const architect = ARCHITECTS.find((a) => a.id === input.architectId);
  if (!architect || architect.id === "cto") {
    throw new Error("Unknown architect.");
  }

  const existing = row.decisions.find((d) => d.architectId === input.architectId);
  if (!existing) throw new Error("Decision slot missing.");

  const options = JSON.parse(existing.optionsConsidered) as string[];
  if (!options.includes(input.decision)) {
    throw new Error(
      "Decision must be one of the options considered for this architect.",
    );
  }

  await prisma.engineeringDecision.update({
    where: { id: existing.id },
    data: {
      decision: input.decision,
      rationale: input.rationale,
      status: "draft",
    },
  });

  // Clear prior arbitration — must re-run CTO
  await prisma.engineeringDecisionSet.update({
    where: { id: input.decisionSetId },
    data: { status: "draft", arbitrationJson: null },
  });

  const updated = await loadSet(input.decisionSetId);
  return updated ? mapSet(updated) : null;
}
