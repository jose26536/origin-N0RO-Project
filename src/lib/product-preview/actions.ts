"use server";

import { prisma } from "@/lib/db";
import { requireOwnedProject, requireProjectAccess } from "@/lib/auth/guards";
import { loadBlueprint } from "@/lib/brain/persist";
import {
  type MarkPaidResult,
  testMarkPaidResult,
} from "@/lib/payments/provenance";
import {
  applyImprovementHeuristics,
  generateProductPreview,
  computeDesignScore,
} from "./generate";
import { improveProductApp, freezeProductApp } from "@/lib/product-synthesis";
import {
  buildCollaborationReport,
  buildComponentRegistry,
  buildImproveInstructionFromPatch,
  emptyCollaboration,
  generateAiSuggestions,
  interpretComponentFeedback,
  mergeRegistryPreserve,
} from "./collaboration";
import type {
  ProductPreviewOverview,
  ProductPreviewPayload,
  ProductPreviewStatus,
} from "./types";
import { DESIGN_SCORE_THRESHOLD } from "./types";

function parse(raw: string): ProductPreviewPayload {
  return JSON.parse(raw) as ProductPreviewPayload;
}

async function projectHints(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      ideaDescription: true,
      customers: true,
      problem: true,
      needsAdmin: true,
      platform: true,
      status: true,
    },
  });
  return project;
}

async function isPaid(projectId: string): Promise<boolean> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true },
  });
  if (project?.status === "paid" || project?.status === "building") return true;
  const invoice = await prisma.invoice.findFirst({
    where: {
      projectId,
      status: { in: ["paid", "succeeded", "complete"] },
    },
  });
  return Boolean(invoice);
}

export async function getProductPreviewOverview(
  projectId: string,
): Promise<ProductPreviewOverview | null> {
  await requireProjectAccess(projectId);
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const rows = await prisma.productPreviewSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    rows[0] ??
    null;
  const approved = rows.some((r) => r.status === "approved" && r.approvedAt);
  const paid = await isPaid(projectId);

  return {
    projectId,
    startupName: blueprint.startupName,
    current: currentRow ? parse(currentRow.payload) : null,
    approved,
    paid,
    canGenerateProposal: approved,
    canStartExecution: approved && paid,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as ProductPreviewStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function ensureProductPreview(
  projectId: string,
): Promise<ProductPreviewPayload> {
  const existing = await getProductPreviewOverview(projectId);
  if (
    existing?.current &&
    existing.current.status !== "archived" &&
    existing.current.app
  ) {
    const current = existing.current;
    const app = current.app;
    if (!app) {
      return generateAndPersistPreview(projectId, { forceNew: true });
    }
    if (!current.collaboration) {
      const registry = buildComponentRegistry(app);
      current.collaboration = {
        ...emptyCollaboration(),
        registry,
        suggestions: generateAiSuggestions({ app, registry }),
      };
      const session = await prisma.productPreviewSession.findFirst({
        where: {
          projectId,
          status: { notIn: ["archived", "superseded"] },
        },
        orderBy: { version: "desc" },
      });
      if (session && session.status !== "approved") {
        await savePreviewPayload(session.id, current);
      }
    }
    return current;
  }
  return generateAndPersistPreview(projectId, { forceNew: true });
}

export async function generateAndPersistPreview(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<ProductPreviewPayload> {
  await requireProjectAccess(projectId);
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required before product preview.");
  }
  const hints = await projectHints(projectId);
  const latest = await prisma.productPreviewSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (latest && !options?.forceNew && latest.status === "approved") {
    return parse(latest.payload);
  }

  if (latest && latest.status !== "archived" && latest.status !== "superseded") {
    await prisma.productPreviewSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  let payload = generateProductPreview({
    id,
    projectId,
    version,
    blueprint,
    hints: hints ?? undefined,
    previous: latest ? parse(latest.payload) : null,
  });

  // Auto-regenerate polish pass if below threshold (deterministic heuristics)
  let guard = 0;
  while (!payload.designScore.passes && guard < 2) {
    const polish = applyImprovementHeuristics(
      payload,
      "Make UI more premium and minimal with stronger consistency",
    );
    payload = generateProductPreview({
      id,
      projectId,
      version,
      blueprint,
      hints: hints ?? undefined,
      previous: payload,
      theme: polish.theme ?? payload.theme,
      brandOverrides: polish.brandOverrides,
    });
    payload.improvements = [
      ...payload.improvements,
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        instruction: "auto-threshold polish",
        summary: polish.summary,
      },
    ];
    payload.designScore.notes.push(
      `Auto polish #${guard + 1} (threshold ${DESIGN_SCORE_THRESHOLD})`,
    );
    guard += 1;
  }

  await prisma.productPreviewSession.create({
    data: {
      id,
      projectId,
      version,
      status: payload.status,
      payload: JSON.stringify(payload),
    },
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "preview_ready" },
  });

  return payload;
}

export async function improveProductPreview(
  projectId: string,
  instruction: string,
): Promise<ProductPreviewPayload> {
  await requireProjectAccess(projectId);
  const trimmed = instruction.trim();
  if (!trimmed) throw new Error("Describe what to improve.");

  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const hints = await projectHints(projectId);

  const latest = await prisma.productPreviewSession.findFirst({
    where: { projectId, status: { notIn: ["archived"] } },
    orderBy: { version: "desc" },
  });
  if (!latest) throw new Error("Generate a product first.");
  if (latest.status === "approved") {
    throw new Error(
      "Approved product is immutable. Revisions are only available before approval.",
    );
  }

  const previous = parse(latest.payload);
  if (previous.immutable || previous.app?.frozen) {
    throw new Error("Approved product is immutable.");
  }

  await prisma.productPreviewSession.update({
    where: { id: latest.id },
    data: { status: "superseded" },
  });

  const version = latest.version + 1;
  const id = crypto.randomUUID();

  // Ensure app exists (migrate older previews)
  let base = previous;
  if (!base.app) {
    base = generateProductPreview({
      id,
      projectId,
      version,
      blueprint,
      hints: hints ?? undefined,
      previous,
    });
  }

  const result = improveProductApp({
    app: base.app!,
    blueprint,
    brand: base.brand,
    theme: base.theme,
    instruction: trimmed,
    hints: hints ?? undefined,
  });

  const brand = { ...base.brand, ...result.brandPatches };
  const theme = result.theme ?? base.theme;

  let payload: ProductPreviewPayload = generateProductPreview({
    id,
    projectId,
    version,
    blueprint,
    hints: hints ?? undefined,
    previous: {
      ...base,
      brand,
      theme,
      app: result.app,
    },
    theme,
    brandOverrides: result.brandPatches,
  });

  // Keep incremental app from improveProductApp (affected components)
  payload = {
    ...payload,
    app: result.app,
    brand,
    theme,
    designScore: computeDesignScore({
      brand,
      screens: payload.screens,
      theme,
      navigation: payload.navigation,
      app: result.app,
    }),
    improvements: [
      ...previous.improvements,
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        instruction: trimmed,
        summary: `${result.summary} · touched ${result.app.affectedComponentIds.length} files`,
      },
    ],
    history: [
      ...payload.history,
      {
        id: crypto.randomUUID(),
        action: "incremental_improve",
        note: trimmed.slice(0, 200),
        createdAt: new Date().toISOString(),
      },
    ],
  };
  await prisma.productPreviewSession.create({
    data: {
      id,
      projectId,
      version,
      status: "ready",
      payload: JSON.stringify(payload),
    },
  });

  return payload;
}

export async function approveProductPreview(
  projectId: string,
): Promise<ProductPreviewPayload> {
  await requireProjectAccess(projectId);
  const latest = await prisma.productPreviewSession.findFirst({
    where: { projectId, status: { notIn: ["archived", "superseded"] } },
    orderBy: { version: "desc" },
  });
  if (!latest) throw new Error("No preview to approve.");

  const payload = parse(latest.payload);
  if (!payload.designScore.passes) {
    throw new Error(
      `Design score ${payload.designScore.overall} is below ${payload.designScore.threshold}. Improve the preview first.`,
    );
  }

  const approvedAt = new Date();
  payload.status = "approved";
  payload.approvedAt = approvedAt.toISOString();
  payload.updatedAt = approvedAt.toISOString();
  payload.immutable = true;
  if (payload.app) {
    payload.app = freezeProductApp(payload.app);
  }
  payload.history.push({
    id: crypto.randomUUID(),
    action: "approved",
    note: "Customer approved generated product — immutable contract",
    createdAt: approvedAt.toISOString(),
  });

  await prisma.productPreviewSession.update({
    where: { id: latest.id },
    data: {
      status: "approved",
      approvedAt,
      payload: JSON.stringify(payload),
    },
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "preview_approved" },
  });

  return payload;
}

export async function assertPreviewApproved(projectId: string): Promise<void> {
  await requireProjectAccess(projectId);
  const approved = await prisma.productPreviewSession.findFirst({
    where: { projectId, status: "approved" },
  });
  if (!approved) {
    throw new Error(
      "Approve the interactive product preview before continuing to commercial proposal.",
    );
  }
}

export async function assertExecutionUnlocked(projectId: string): Promise<void> {
  await assertPreviewApproved(projectId);
  const paid = await isPaid(projectId);
  if (!paid) {
    throw new Error(
      "Payment is required before Execution OS and AI workers can start.",
    );
  }
}

export async function markProjectPaidAfterCheckout(
  projectId: string,
): Promise<MarkPaidResult> {
  await requireOwnedProject(projectId);
  await assertPreviewApproved(projectId);

  const invoice = await prisma.invoice.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
  if (invoice) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: "paid",
        readyForCheckout: false,
      },
    });
  }

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "building" },
  });

  // Local "paid"/"building" unlocks the test dashboard. Not a provider charge.
  return testMarkPaidResult("building");
}

export async function getSalesPhase(projectId: string): Promise<{
  phase:
    | "interview"
    | "analysing"
    | "product_preview"
    | "proposal"
    | "building";
  approvedPreview: boolean;
  paid: boolean;
}> {
  await requireProjectAccess(projectId);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true },
  });
  if (!project) throw new Error("Project not found.");

  const paid = await isPaid(projectId);
  const approvedPreview = Boolean(
    await prisma.productPreviewSession.findFirst({
      where: { projectId, status: "approved" },
    }),
  );

  if (paid || project.status === "building") {
    return { phase: "building", approvedPreview, paid: true };
  }
  if (approvedPreview || project.status === "preview_approved") {
    return { phase: "proposal", approvedPreview: true, paid: false };
  }
  if (
    project.status === "blueprint_ready" ||
    project.status === "preview_ready"
  ) {
    return { phase: "product_preview", approvedPreview: false, paid: false };
  }
  if (project.status === "analysing") {
    return { phase: "analysing", approvedPreview: false, paid: false };
  }
  return { phase: "interview", approvedPreview: false, paid: false };
}

async function loadMutablePreview(projectId: string) {
  await requireProjectAccess(projectId);
  const latest = await prisma.productPreviewSession.findFirst({
    where: { projectId, status: { notIn: ["archived", "superseded"] } },
    orderBy: { version: "desc" },
  });
  if (!latest) throw new Error("Generate a product first.");
  if (latest.status === "approved") {
    throw new Error("Approved product is immutable.");
  }
  const payload = parse(latest.payload);
  if (payload.immutable || payload.app?.frozen) {
    throw new Error("Approved product is immutable.");
  }
  if (!payload.collaboration && payload.app) {
    const registry = buildComponentRegistry(payload.app);
    payload.collaboration = {
      ...emptyCollaboration(),
      registry,
      suggestions: generateAiSuggestions({ app: payload.app, registry }),
    };
  }
  if (!payload.collaboration) {
    throw new Error("Collaboration workspace is unavailable.");
  }
  return { latest, payload };
}

async function savePreviewPayload(
  sessionId: string,
  payload: ProductPreviewPayload,
) {
  payload.updatedAt = new Date().toISOString();
  await prisma.productPreviewSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(payload) },
  });
  return payload;
}

export async function addComponentComment(input: {
  projectId: string;
  componentId: string;
  body: string;
  kind?: import("./collaboration/types").CommentKind;
  priority?: "low" | "medium" | "high";
  attachment?: string | null;
  emoji?: string | null;
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  const reviewer =
    collab.reviewers.find((r) => r.id === collab.activeReviewerId) ??
    collab.reviewers[0]!;
  const component = collab.registry.find((c) => c.id === input.componentId);
  if (!component) throw new Error("Unknown component.");
  if (component.locked || component.workflow === "frozen") {
    throw new Error("Component is locked.");
  }

  const comment = {
    id: crypto.randomUUID(),
    componentId: input.componentId,
    kind: input.kind ?? "text",
    body: input.body.trim(),
    attachment: input.attachment ?? null,
    emoji: input.emoji ?? null,
    priority: input.priority ?? "medium",
    status: "open" as const,
    authorId: reviewer.id,
    authorName: reviewer.name,
    authorRole: reviewer.role,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  };
  if (!comment.body && !comment.emoji && !comment.attachment) {
    throw new Error("Comment cannot be empty.");
  }

  collab.comments = [comment, ...collab.comments];
  collab.selectedComponentId = input.componentId;
  collab.presence = collab.presence.map((p) =>
    p.id === reviewer.id
      ? {
          ...p,
          activity: "commenting" as const,
          componentId: input.componentId,
          updatedAt: new Date().toISOString(),
        }
      : p,
  );
  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function resolveComponentComment(input: {
  projectId: string;
  commentId: string;
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  collab.comments = collab.comments.map((c) =>
    c.id === input.commentId
      ? {
          ...c,
          status: "resolved" as const,
          resolvedAt: new Date().toISOString(),
        }
      : c,
  );
  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function applyComponentFeedback(input: {
  projectId: string;
  componentId: string;
  comment: string;
}): Promise<ProductPreviewPayload> {
  const { payload: before } = await loadMutablePreview(input.projectId);
  const collab = before.collaboration!;
  const component = collab.registry.find((c) => c.id === input.componentId);
  if (!component) throw new Error("Unknown component.");
  if (component.locked || component.workflow === "frozen") {
    throw new Error("Component is locked.");
  }

  const interpreted = interpretComponentFeedback({
    component,
    comment: input.comment,
  });
  const changeId = crypto.randomUUID();
  const now = new Date().toISOString();

  collab.changes = [
    {
      id: changeId,
      componentId: input.componentId,
      instruction: input.comment,
      status: "pending",
      aiSummary: interpreted.summary,
      affectedIds: interpreted.targets,
      createdAt: now,
      updatedAt: now,
    },
    ...collab.changes,
  ];
  collab.presence = collab.presence.map((p) =>
    p.role === "owner"
      ? {
          ...p,
          activity: "ai_working" as const,
          componentId: input.componentId,
          updatedAt: now,
        }
      : p,
  );
  before.collaboration = collab;

  // Persist pending state on current session before improve creates a new version
  const latest = await prisma.productPreviewSession.findFirst({
    where: { projectId: input.projectId, status: { notIn: ["archived", "superseded"] } },
    orderBy: { version: "desc" },
  });
  if (latest) await savePreviewPayload(latest.id, before);

  const improveInstruction = buildImproveInstructionFromPatch(interpreted);
  const next = await improveProductPreview(input.projectId, improveInstruction);

  // Carry collaboration forward onto the new version
  const prevCollab = before.collaboration!;
  const nextRegistry = mergeRegistryPreserve(
    prevCollab.registry,
    next.app ? buildComponentRegistry(next.app) : prevCollab.registry,
  ).map((item) =>
    item.id === input.componentId || interpreted.targets.includes(item.id)
      ? {
          ...item,
          version: item.version + 1,
          workflow: "ai_applied" as const,
        }
      : item,
  );

  const versionEntry = {
    id: crypto.randomUUID(),
    componentId: input.componentId,
    version:
      (prevCollab.versions.find((v) => v.componentId === input.componentId)
        ?.version ?? 0) + 1,
    label: `v${(prevCollab.registry.find((c) => c.id === input.componentId)?.version ?? 0) + 1}`,
    summary: interpreted.summary,
    snapshot: {
      styleHints: interpreted.styleHints,
      layoutHint: interpreted.layoutHint,
      instruction: input.comment,
    },
    createdAt: new Date().toISOString(),
    authorName: "NORO AI",
  };

  const diff = {
    id: crypto.randomUUID(),
    componentId: input.componentId,
    beforeLabel: `v${component.version}`,
    afterLabel: `v${component.version + 1}`,
    added: interpreted.styleHints.map((h) => `style:${h}`),
    removed: [],
    modified: [
      component.name,
      ...interpreted.targets.filter((t) => t !== input.componentId),
    ],
    at: new Date().toISOString(),
  };

  const preference =
    interpreted.styleHints.length > 0
      ? {
          id: crypto.randomUUID(),
          kind: "style" as const,
          value: interpreted.styleHints.join(", "),
          source: "accepted" as const,
          at: new Date().toISOString(),
        }
      : null;

  const updatedCollab = {
    ...prevCollab,
    registry: nextRegistry,
    versions: [versionEntry, ...prevCollab.versions],
    diffs: [diff, ...prevCollab.diffs],
    preferences: preference
      ? [preference, ...prevCollab.preferences]
      : prevCollab.preferences,
    changes: prevCollab.changes.map((c) =>
      c.id === changeId
        ? {
            ...c,
            status: "customer_review" as const,
            updatedAt: new Date().toISOString(),
            aiSummary: `${interpreted.summary} · applied`,
            affectedIds: next.app?.affectedComponentIds?.length
              ? next.app.affectedComponentIds
              : interpreted.targets,
          }
        : c,
    ),
    selectedComponentId: input.componentId,
    presence: prevCollab.presence.map((p) =>
      p.role === "owner"
        ? {
            ...p,
            activity: "reviewing" as const,
            componentId: input.componentId,
            updatedAt: new Date().toISOString(),
          }
        : p,
    ),
  };

  next.collaboration = updatedCollab;

  const saved = await prisma.productPreviewSession.findFirst({
    where: { projectId: input.projectId, status: { notIn: ["archived", "superseded"] } },
    orderBy: { version: "desc" },
  });
  if (saved) {
    await savePreviewPayload(saved.id, next);
  }
  return next;
}

export async function reviewComponentChange(input: {
  projectId: string;
  changeId: string;
  decision: "approved" | "rejected";
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  const change = collab.changes.find((c) => c.id === input.changeId);
  if (!change) throw new Error("Change not found.");

  collab.changes = collab.changes.map((c) =>
    c.id === input.changeId
      ? {
          ...c,
          status: input.decision,
          updatedAt: new Date().toISOString(),
          approvedAt:
            input.decision === "approved" ? new Date().toISOString() : null,
        }
      : c,
  );
  collab.registry = collab.registry.map((r) =>
    r.id === change.componentId || change.affectedIds.includes(r.id)
      ? {
          ...r,
          workflow:
            input.decision === "approved" ? ("approved" as const) : ("draft" as const),
          locked: input.decision === "approved" ? r.locked : false,
        }
      : r,
  );

  if (input.decision === "rejected") {
    collab.preferences = [
      {
        id: crypto.randomUUID(),
        kind: "interaction",
        value: `Rejected: ${change.instruction.slice(0, 120)}`,
        source: "rejected",
        at: new Date().toISOString(),
      },
      ...collab.preferences,
    ];
  } else {
    collab.preferences = [
      {
        id: crypto.randomUUID(),
        kind: "style",
        value: `Accepted: ${change.instruction.slice(0, 120)}`,
        source: "accepted",
        at: new Date().toISOString(),
      },
      ...collab.preferences,
    ];
  }

  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function freezeComponent(input: {
  projectId: string;
  componentId: string;
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  collab.registry = collab.registry.map((r) =>
    r.id === input.componentId
      ? { ...r, locked: true, workflow: "frozen" as const }
      : r,
  );
  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function setSuggestionDecision(input: {
  projectId: string;
  suggestionId: string;
  decision: "accepted" | "rejected" | "asked";
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  const suggestion = collab.suggestions.find((s) => s.id === input.suggestionId);
  if (!suggestion) throw new Error("Suggestion not found.");

  collab.suggestions = collab.suggestions.map((s) =>
    s.id === input.suggestionId ? { ...s, status: input.decision } : s,
  );
  payload.collaboration = collab;

  if (input.decision === "accepted" && suggestion.componentId) {
    await savePreviewPayload(latest.id, payload);
    return applyComponentFeedback({
      projectId: input.projectId,
      componentId: suggestion.componentId,
      comment: suggestion.detail,
    });
  }

  return savePreviewPayload(latest.id, payload);
}

export async function selectCollaborationComponent(input: {
  projectId: string;
  componentId: string | null;
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  collab.selectedComponentId = input.componentId;
  collab.presence = collab.presence.map((p) =>
    p.id === collab.activeReviewerId
      ? {
          ...p,
          activity: "viewing" as const,
          componentId: input.componentId,
          updatedAt: new Date().toISOString(),
        }
      : p,
  );
  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function setActiveReviewer(input: {
  projectId: string;
  reviewerId: string;
}): Promise<ProductPreviewPayload> {
  const { latest, payload } = await loadMutablePreview(input.projectId);
  const collab = payload.collaboration!;
  if (!collab.reviewers.some((r) => r.id === input.reviewerId)) {
    throw new Error("Unknown reviewer.");
  }
  collab.activeReviewerId = input.reviewerId;
  payload.collaboration = collab;
  return savePreviewPayload(latest.id, payload);
}

export async function getCollaborationReportAction(projectId: string) {
  const overview = await getProductPreviewOverview(projectId);
  const collab = overview?.current?.collaboration;
  if (!collab) return null;
  return buildCollaborationReport({
    comments: collab.comments,
    changes: collab.changes,
    suggestions: collab.suggestions,
  });
}
