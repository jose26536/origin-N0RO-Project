"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import {
  applyIntelligenceToPackage,
  type RequirementsPackagePayload,
} from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import {
  addComment,
  appendAudit,
  appendHistory,
  assertTransition,
  buildEngineeringSession,
  buildSoftwareArchitectureDecision,
  buildBackendArchitectureDecision,
  buildDatabaseArchitectureDecision,
  buildApiArchitectureDecision,
  buildSecurityArchitectureDecision,
  buildPerformanceScalabilityDecisions,
  buildCtoReviewDecision,
  detectConflicts,
  openArbitrationsFromConflicts,
  type EngineeringOverview,
  type EngineeringSessionPayload,
  type PackageStatus,
  type SoftwareArchitectureDecision,
  type BackendArchitectureDecision,
  type DatabaseArchitectureDecision,
  type ApiArchitectureDecision,
  type SecurityArchitectureDecision,
  type PerformanceArchitectureDecision,
  type ScalabilityArchitectureDecision,
  type CtoReviewDecision,
} from "@/lib/engineering";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("engineering", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseRequirements(raw: string): RequirementsPackagePayload {
  const pkg = JSON.parse(raw) as RequirementsPackagePayload;
  if (!pkg.intelligence) {
    try {
      return applyIntelligenceToPackage(pkg);
    } catch {
      return { ...pkg, intelligence: null };
    }
  }
  return pkg;
}

function parseUseCases(raw: string): UseCasesPackagePayload {
  return JSON.parse(raw) as UseCasesPackagePayload;
}

function parseDomain(raw: string): DomainModelPackagePayload {
  return JSON.parse(raw) as DomainModelPackagePayload;
}

function parseSession(raw: string): EngineeringSessionPayload {
  const session = JSON.parse(raw) as EngineeringSessionPayload;
  if (session.softwareArchitecture === undefined) {
    session.softwareArchitecture = null;
  }
  if (session.backendArchitecture === undefined) {
    session.backendArchitecture = null;
  }
  if (session.databaseArchitecture === undefined) {
    session.databaseArchitecture = null;
  }
  if (session.apiArchitecture === undefined) {
    session.apiArchitecture = null;
  }
  if (session.securityArchitecture === undefined) {
    session.securityArchitecture = null;
  }
  if (session.performanceArchitecture === undefined) {
    session.performanceArchitecture = null;
  }
  if (session.scalabilityArchitecture === undefined) {
    session.scalabilityArchitecture = null;
  }
  if (session.ctoReview === undefined) {
    session.ctoReview = null;
  }
  return session;
}

export async function getEngineeringOverview(
  projectId: string,
): Promise<EngineeringOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  const rows = await prisma.engineeringSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    rows[0] ??
    null;

  return {
    projectId,
    startupName: blueprint.startupName,
    domainModelPackageId: approvedDm?.id ?? null,
    domainModelVersion: approvedDm?.version ?? null,
    domainModelStatus:
      (approvedDm?.status as EngineeringOverview["domainModelStatus"]) ?? null,
    current: currentRow ? parseSession(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as PackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function openEngineeringSession(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<EngineeringSessionPayload> {
  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm) {
    throw new Error(
      "Engineering Brain requires an approved Domain Model Package.",
    );
  }

  const domainModel = parseDomain(approvedDm.payload);
  const latest = await prisma.engineeringSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (!options?.forceNew && latest && latest.status === "draft") {
    const previous = parseSession(latest.payload);
    const refreshed = buildEngineeringSession({
      id: latest.id,
      projectId,
      version: latest.version,
      domainModel,
      previous,
    });
    refreshed.history = appendHistory(previous.history, {
      action: "regenerated",
      note: `Rebuilt draft session v${latest.version}`,
    });
    refreshed.audit = appendAudit(refreshed.audit, {
      action: "updated",
      actor: "engineering-brain",
      targetType: "session",
      targetId: refreshed.id,
      note: "Draft session regenerated",
    });

    await prisma.engineeringSession.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(refreshed),
        domainModelPackageId: domainModel.id,
        domainModelVersion: domainModel.version,
        status: refreshed.status,
      },
    });
    return refreshed;
  }

  if (latest && latest.status !== "archived" && latest.status !== "superseded") {
    const prior = parseSession(latest.payload);
    prior.status = latest.status === "approved" ? "superseded" : "archived";
    prior.updatedAt = new Date().toISOString();
    prior.history = appendHistory(prior.history, {
      action: prior.status === "superseded" ? "superseded" : "archived",
      note: `Session v${prior.version} ${prior.status}`,
    });
    prior.audit = appendAudit(prior.audit, {
      action: prior.status === "superseded" ? "superseded" : "archived",
      actor: "engineering-brain",
      targetType: "session",
      targetId: prior.id,
      note: `Auto-${prior.status} before new session`,
    });
    await prisma.engineeringSession.update({
      where: { id: latest.id },
      data: {
        status: prior.status,
        payload: JSON.stringify(prior),
      },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseSession(latest.payload) : null;
  const session = buildEngineeringSession({
    id,
    projectId,
    version,
    domainModel,
    previous,
  });

  await prisma.engineeringSession.create({
    data: {
      id: session.id,
      projectId,
      version: session.version,
      status: session.status,
      domainModelPackageId: session.domainModelPackageId,
      domainModelVersion: session.domainModelVersion,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function transitionEngineeringSession(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);

  const session = parseSession(row.payload);
  assertTransition(session.status, to);

  const now = new Date().toISOString();
  session.status = to;
  session.updatedAt = now;
  if (to === "approved") {
    const errors = session.validation.filter((v) => v.severity === "error");
    const conflictErrors = session.conflicts.filter((c) => c.severity === "error");
    if (errors.length > 0 || conflictErrors.length > 0) {
      throw new Error(
        `Cannot approve: ${errors.length + conflictErrors.length} error(s) remain.`,
      );
    }
    session.approvedAt = now;
  }

  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : to === "superseded"
            ? "superseded"
            : "reviewed",
    note: `Session transition ${row.status} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "engineering-brain",
    targetType: "session",
    targetId: session.id,
    note: `${session.status} (was ${row.status})`,
    createdAt: now,
  });

  // Refresh conflict/arbitration snapshot (detection only)
  session.conflicts = detectConflicts({
    registry: session.registry,
    decisions: session.decisions,
  });
  session.arbitrations = openArbitrationsFromConflicts(
    session.conflicts,
    session.arbitrations,
  );

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: {
      status: to,
      approvedAt: to === "approved" ? new Date(now) : row.approvedAt,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function approveEngineeringSession(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  return transitionEngineeringSession(sessionId, "approved");
}

export async function commentEngineeringSession(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;

  const session = parseSession(row.payload);
  const now = new Date().toISOString();
  session.comments = addComment(session.comments, {
    targetType: "session",
    targetId: session.id,
    body,
    kind: "comment",
  });
  session.history = appendHistory(session.history, {
    action: "commented",
    note: body.trim().slice(0, 80),
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "session",
    targetId: session.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });
  session.updatedAt = now;

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncSoftwareDecisionSlot(
  session: EngineeringSessionPayload,
  sad: SoftwareArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "software") return d;
    return {
      ...d,
      status: sad.status,
      reason: `${sad.decision.join(" + ")} — ${sad.rationale.slice(0, 180)}`,
      sources: sad.sources,
      updatedAt: now,
      approvedAt: sad.approvedAt,
      version: sad.version,
      supersedes: sad.supersedes,
    };
  });
}

export async function runSoftwareArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run Software Architect on an archived session.");
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "Software Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const session = parseSession(row.payload);
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "Software Architect can only run while the session is draft or in review.",
    );
  }

  const sad = buildSoftwareArchitectureDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    previous: session.softwareArchitecture,
  });

  const now = new Date().toISOString();
  session.softwareArchitecture = sad;
  syncSoftwareDecisionSlot(session, sad, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `Software Architect → ${sad.decision.join(" + ")}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "software-architect",
    targetType: "software_architecture",
    targetId: sad.id,
    note: sad.decision.join(" + "),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionSoftwareArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.softwareArchitecture) {
    throw new Error("Run Software Architect before changing decision status.");
  }

  const from = session.softwareArchitecture.status;
  assertTransition(from, to);

  if (to === "approved") {
    const errors = session.softwareArchitecture.validation.filter(
      (v) => v.severity === "error",
    );
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve Software Architecture: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.softwareArchitecture = {
    ...session.softwareArchitecture,
    status: to,
    updatedAt: now,
    approvedAt: to === "approved" ? now : session.softwareArchitecture.approvedAt,
    history: [
      ...session.softwareArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncSoftwareDecisionSlot(session, session.softwareArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `Software Architecture ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "software-architect",
    targetType: "software_architecture",
    targetId: session.softwareArchitecture.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentSoftwareArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.softwareArchitecture) {
    throw new Error("Run Software Architect before commenting.");
  }

  const now = new Date().toISOString();
  session.softwareArchitecture = {
    ...session.softwareArchitecture,
    comments: [
      {
        id: crypto.randomUUID(),
        body: body.trim(),
        createdAt: now,
      },
      ...session.softwareArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.softwareArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "software_architecture",
    targetId: session.softwareArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncBackendDecisionSlot(
  session: EngineeringSessionPayload,
  bad: BackendArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "backend") return d;
    return {
      ...d,
      status: bad.status,
      reason: `${bad.decision} — ${bad.rationale.slice(0, 180)}`,
      sources: bad.sources.map((s) => ({
        kind:
          s.kind === "software_architecture"
            ? ("session" as const)
            : (s.kind as
                | "domain_model"
                | "requirement"
                | "use_case"
                | "entity"
                | "session"),
        ref: s.ref,
      })),
      updatedAt: now,
      approvedAt: bad.approvedAt,
      version: bad.version,
      supersedes: bad.supersedes,
    };
  });
}

export async function runBackendArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run Backend Architect on an archived session.");
  }

  const session = parseSession(row.payload);
  if (
    !session.softwareArchitecture ||
    session.softwareArchitecture.status !== "approved"
  ) {
    throw new Error(
      "Backend Architect requires an approved Software Architect decision.",
    );
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "Backend Architect can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "Backend Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const bad = buildBackendArchitectureDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture,
    previous: session.backendArchitecture,
  });

  const now = new Date().toISOString();
  session.backendArchitecture = bad;
  syncBackendDecisionSlot(session, bad, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `Backend Architect → ${bad.framework}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "backend-architect",
    targetType: "backend_architecture",
    targetId: bad.id,
    note: bad.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionBackendArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.backendArchitecture) {
    throw new Error("Run Backend Architect before changing decision status.");
  }

  const from = session.backendArchitecture.status;
  assertTransition(from, to);

  if (to === "approved") {
    const errors = session.backendArchitecture.architectureValidation.filter(
      (v) => v.severity === "error",
    );
    if (
      errors.length > 0 ||
      session.backendArchitecture.blockingIssues.length > 0
    ) {
      throw new Error(
        `Cannot approve Backend Architecture: ${errors.length || session.backendArchitecture.blockingIssues.length} blocking issue(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.backendArchitecture = {
    ...session.backendArchitecture,
    status: to,
    updatedAt: now,
    approvedAt:
      to === "approved" ? now : session.backendArchitecture.approvedAt,
    history: [
      ...session.backendArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncBackendDecisionSlot(session, session.backendArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `Backend Architecture ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "backend-architect",
    targetType: "backend_architecture",
    targetId: session.backendArchitecture.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentBackendArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.backendArchitecture) {
    throw new Error("Run Backend Architect before commenting.");
  }

  const now = new Date().toISOString();
  session.backendArchitecture = {
    ...session.backendArchitecture,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.backendArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.backendArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "backend_architecture",
    targetId: session.backendArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncDatabaseDecisionSlot(
  session: EngineeringSessionPayload,
  dad: DatabaseArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "database") return d;
    return {
      ...d,
      status: dad.status,
      reason: `${dad.decision} — ${dad.rationale.slice(0, 180)}`,
      sources: dad.sources.map((s) => ({
        kind:
          s.kind === "software_architecture" ||
          s.kind === "backend_architecture"
            ? ("session" as const)
            : (s.kind as
                | "domain_model"
                | "requirement"
                | "use_case"
                | "entity"
                | "session"),
        ref: s.ref,
      })),
      updatedAt: now,
      approvedAt: dad.approvedAt,
      version: dad.version,
      supersedes: dad.supersedes,
    };
  });
}

export async function runDatabaseArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run Database Architect on an archived session.");
  }

  const session = parseSession(row.payload);
  if (
    !session.softwareArchitecture ||
    session.softwareArchitecture.status !== "approved"
  ) {
    throw new Error(
      "Database Architect requires an approved Software Architect decision.",
    );
  }
  if (
    !session.backendArchitecture ||
    session.backendArchitecture.status !== "approved"
  ) {
    throw new Error(
      "Database Architect requires an approved Backend Architect decision.",
    );
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "Database Architect can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "Database Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const dad = buildDatabaseArchitectureDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture,
    backendArchitecture: session.backendArchitecture,
    previous: session.databaseArchitecture,
  });

  const now = new Date().toISOString();
  session.databaseArchitecture = dad;
  syncDatabaseDecisionSlot(session, dad, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `Database Architect → ${dad.database}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "database-architect",
    targetType: "database_architecture",
    targetId: dad.id,
    note: dad.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionDatabaseArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.databaseArchitecture) {
    throw new Error("Run Database Architect before changing decision status.");
  }

  const from = session.databaseArchitecture.status;
  assertTransition(from, to);

  if (to === "approved") {
    const errors = session.databaseArchitecture.architectureValidation.filter(
      (v) => v.severity === "error",
    );
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve Database Architecture: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.databaseArchitecture = {
    ...session.databaseArchitecture,
    status: to,
    updatedAt: now,
    approvedAt:
      to === "approved" ? now : session.databaseArchitecture.approvedAt,
    history: [
      ...session.databaseArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncDatabaseDecisionSlot(session, session.databaseArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `Database Architecture ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "database-architect",
    targetType: "database_architecture",
    targetId: session.databaseArchitecture.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentDatabaseArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.databaseArchitecture) {
    throw new Error("Run Database Architect before commenting.");
  }

  const now = new Date().toISOString();
  session.databaseArchitecture = {
    ...session.databaseArchitecture,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.databaseArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.databaseArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "database_architecture",
    targetId: session.databaseArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncApiDecisionSlot(
  session: EngineeringSessionPayload,
  aad: ApiArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "api") return d;
    return {
      ...d,
      status: aad.status,
      reason: `${aad.decision} — ${aad.rationale.slice(0, 180)}`,
      sources: aad.sources.map((s) => ({
        kind:
          s.kind === "software_architecture" ||
          s.kind === "backend_architecture" ||
          s.kind === "database_architecture"
            ? ("session" as const)
            : (s.kind as
                | "domain_model"
                | "requirement"
                | "use_case"
                | "entity"
                | "session"),
        ref: s.ref,
      })),
      updatedAt: now,
      approvedAt: aad.approvedAt,
      version: aad.version,
      supersedes: aad.supersedes,
    };
  });
}

export async function runApiArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run API Architect on an archived session.");
  }

  const session = parseSession(row.payload);
  if (session.softwareArchitecture?.status !== "approved") {
    throw new Error(
      "API Architect requires an approved Software Architect decision.",
    );
  }
  if (session.backendArchitecture?.status !== "approved") {
    throw new Error(
      "API Architect requires an approved Backend Architect decision.",
    );
  }
  if (session.databaseArchitecture?.status !== "approved") {
    throw new Error(
      "API Architect requires an approved Database Architect decision.",
    );
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "API Architect can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "API Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const aad = buildApiArchitectureDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture,
    backendArchitecture: session.backendArchitecture,
    databaseArchitecture: session.databaseArchitecture,
    previous: session.apiArchitecture,
  });

  const now = new Date().toISOString();
  session.apiArchitecture = aad;
  syncApiDecisionSlot(session, aad, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `API Architect → ${aad.apiStyle}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "api-architect",
    targetType: "api_architecture",
    targetId: aad.id,
    note: aad.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionApiArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.apiArchitecture) {
    throw new Error("Run API Architect before changing decision status.");
  }

  const from = session.apiArchitecture.status;
  assertTransition(from, to);

  if (to === "approved") {
    const errors = session.apiArchitecture.architectureValidation.filter(
      (v) => v.severity === "error",
    );
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve API Architecture: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.apiArchitecture = {
    ...session.apiArchitecture,
    status: to,
    updatedAt: now,
    approvedAt: to === "approved" ? now : session.apiArchitecture.approvedAt,
    history: [
      ...session.apiArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncApiDecisionSlot(session, session.apiArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `API Architecture ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "api-architect",
    targetType: "api_architecture",
    targetId: session.apiArchitecture.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentApiArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.apiArchitecture) {
    throw new Error("Run API Architect before commenting.");
  }

  const now = new Date().toISOString();
  session.apiArchitecture = {
    ...session.apiArchitecture,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.apiArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.apiArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "api_architecture",
    targetId: session.apiArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncSecurityDecisionSlot(
  session: EngineeringSessionPayload,
  sec: SecurityArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "security") return d;
    return {
      ...d,
      status: sec.status,
      reason: `${sec.decision} — ${sec.rationale.slice(0, 180)}`,
      sources: sec.sources.map((s) => ({
        kind:
          s.kind === "software_architecture" ||
          s.kind === "backend_architecture" ||
          s.kind === "database_architecture" ||
          s.kind === "api_architecture"
            ? ("session" as const)
            : (s.kind as
                | "domain_model"
                | "requirement"
                | "use_case"
                | "entity"
                | "session"),
        ref: s.ref,
      })),
      updatedAt: now,
      approvedAt: sec.approvedAt,
      version: sec.version,
      supersedes: sec.supersedes,
    };
  });
}

export async function runSecurityArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run Security Architect on an archived session.");
  }

  const session = parseSession(row.payload);
  if (session.softwareArchitecture?.status !== "approved") {
    throw new Error(
      "Security Architect requires an approved Software Architect decision.",
    );
  }
  if (session.backendArchitecture?.status !== "approved") {
    throw new Error(
      "Security Architect requires an approved Backend Architect decision.",
    );
  }
  if (session.databaseArchitecture?.status !== "approved") {
    throw new Error(
      "Security Architect requires an approved Database Architect decision.",
    );
  }
  if (session.apiArchitecture?.status !== "approved") {
    throw new Error(
      "Security Architect requires an approved API Architect decision.",
    );
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "Security Architect can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "Security Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const sec = buildSecurityArchitectureDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture,
    backendArchitecture: session.backendArchitecture,
    databaseArchitecture: session.databaseArchitecture,
    apiArchitecture: session.apiArchitecture,
    previous: session.securityArchitecture,
  });

  const now = new Date().toISOString();
  session.securityArchitecture = sec;
  syncSecurityDecisionSlot(session, sec, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `Security Architect → ${sec.authentication.strategy}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "security-architect",
    targetType: "security_architecture",
    targetId: sec.id,
    note: sec.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionSecurityArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.securityArchitecture) {
    throw new Error("Run Security Architect before changing decision status.");
  }

  const from = session.securityArchitecture.status;
  assertTransition(from, to);

  if (to === "approved") {
    const errors = session.securityArchitecture.architectureValidation.filter(
      (v) => v.severity === "error",
    );
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve Security Architecture: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.securityArchitecture = {
    ...session.securityArchitecture,
    status: to,
    updatedAt: now,
    approvedAt:
      to === "approved" ? now : session.securityArchitecture.approvedAt,
    history: [
      ...session.securityArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncSecurityDecisionSlot(session, session.securityArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `Security Architecture ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "security-architect",
    targetType: "security_architecture",
    targetId: session.securityArchitecture.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentSecurityArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.securityArchitecture) {
    throw new Error("Run Security Architect before commenting.");
  }

  const now = new Date().toISOString();
  session.securityArchitecture = {
    ...session.securityArchitecture,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.securityArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.securityArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "security_architecture",
    targetId: session.securityArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncPerfDecisionSlot(
  session: EngineeringSessionPayload,
  perf: PerformanceArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "performance") return d;
    return {
      ...d,
      status: perf.status,
      reason: `${perf.decision} — ${perf.rationale.slice(0, 180)}`,
      sources: mapPerfSources(perf.sources),
      updatedAt: now,
      approvedAt: perf.approvedAt,
      version: perf.version,
      supersedes: perf.supersedes,
    };
  });
}

function syncScaleDecisionSlot(
  session: EngineeringSessionPayload,
  scale: ScalabilityArchitectureDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "scalability") return d;
    return {
      ...d,
      status: scale.status,
      reason: `${scale.decision} — ${scale.rationale.slice(0, 180)}`,
      sources: mapPerfSources(scale.sources),
      updatedAt: now,
      approvedAt: scale.approvedAt,
      version: scale.version,
      supersedes: scale.supersedes,
    };
  });
}

function mapPerfSources(
  sources: PerformanceArchitectureDecision["sources"],
) {
  return sources.map((s) => ({
    kind:
      s.kind === "software_architecture" ||
      s.kind === "backend_architecture" ||
      s.kind === "database_architecture" ||
      s.kind === "api_architecture" ||
      s.kind === "security_architecture"
        ? ("session" as const)
        : (s.kind as
            | "domain_model"
            | "requirement"
            | "use_case"
            | "entity"
            | "session"),
    ref: s.ref,
  }));
}

export async function runPerformanceArchitect(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error(
      "Cannot run Performance & Scalability Architect on an archived session.",
    );
  }

  const session = parseSession(row.payload);
  for (const [label, status] of [
    ["Software Architect", session.softwareArchitecture?.status],
    ["Backend Architect", session.backendArchitecture?.status],
    ["Database Architect", session.databaseArchitecture?.status],
    ["API Architect", session.apiArchitecture?.status],
    ["Security Architect", session.securityArchitecture?.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(
        `Performance & Scalability Architect requires an approved ${label} decision.`,
      );
    }
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "Performance & Scalability Architect can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "Performance & Scalability Architect requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const { performance, scalability } = buildPerformanceScalabilityDecisions({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture!,
    backendArchitecture: session.backendArchitecture!,
    databaseArchitecture: session.databaseArchitecture!,
    apiArchitecture: session.apiArchitecture!,
    securityArchitecture: session.securityArchitecture!,
    previousPerformance: session.performanceArchitecture,
    previousScalability: session.scalabilityArchitecture,
  });

  const now = new Date().toISOString();
  session.performanceArchitecture = performance;
  session.scalabilityArchitecture = scalability;
  syncPerfDecisionSlot(session, performance, now);
  syncScaleDecisionSlot(session, scalability, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `Performance & Scalability → ${performance.capacity.requestsPerSecond} RPS`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "performance-architect",
    targetType: "performance_architecture",
    targetId: performance.id,
    note: performance.decision,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "scalability-architect",
    targetType: "scalability_architecture",
    targetId: scalability.id,
    note: scalability.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionPerformanceArchitecture(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.performanceArchitecture || !session.scalabilityArchitecture) {
    throw new Error(
      "Run Performance & Scalability Architect before changing decision status.",
    );
  }

  const fromPerf = session.performanceArchitecture.status;
  const fromScale = session.scalabilityArchitecture.status;
  assertTransition(fromPerf, to);
  assertTransition(fromScale, to);

  if (to === "approved") {
    const errors = [
      ...session.performanceArchitecture.architectureValidation,
      ...session.scalabilityArchitecture.architectureValidation,
    ].filter((v) => v.severity === "error");
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve Performance & Scalability Architecture: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  session.performanceArchitecture = {
    ...session.performanceArchitecture,
    status: to,
    updatedAt: now,
    approvedAt:
      to === "approved" ? now : session.performanceArchitecture.approvedAt,
    history: [
      ...session.performanceArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${fromPerf} → ${to}`,
        createdAt: now,
      },
    ],
  };
  session.scalabilityArchitecture = {
    ...session.scalabilityArchitecture,
    status: to,
    updatedAt: now,
    approvedAt:
      to === "approved" ? now : session.scalabilityArchitecture.approvedAt,
    history: [
      ...session.scalabilityArchitecture.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${fromScale} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncPerfDecisionSlot(session, session.performanceArchitecture, now);
  syncScaleDecisionSlot(session, session.scalabilityArchitecture, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `Performance & Scalability ${fromPerf} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "performance-architect",
    targetType: "performance_architecture",
    targetId: session.performanceArchitecture.id,
    note: `${fromPerf} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "scalability-architect",
    targetType: "scalability_architecture",
    targetId: session.scalabilityArchitecture.id,
    note: `${fromScale} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentPerformanceArchitecture(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.performanceArchitecture || !session.scalabilityArchitecture) {
    throw new Error("Run Performance & Scalability Architect before commenting.");
  }

  const now = new Date().toISOString();
  const comment = {
    id: crypto.randomUUID(),
    body: body.trim(),
    createdAt: now,
  };
  const historyNote = {
    id: crypto.randomUUID(),
    action: "commented",
    note: body.trim().slice(0, 80),
    createdAt: now,
  };
  session.performanceArchitecture = {
    ...session.performanceArchitecture,
    comments: [comment, ...session.performanceArchitecture.comments].slice(
      0,
      100,
    ),
    history: [...session.performanceArchitecture.history, historyNote],
    updatedAt: now,
  };
  session.scalabilityArchitecture = {
    ...session.scalabilityArchitecture,
    comments: [
      { ...comment, id: crypto.randomUUID() },
      ...session.scalabilityArchitecture.comments,
    ].slice(0, 100),
    history: [
      ...session.scalabilityArchitecture.history,
      { ...historyNote, id: crypto.randomUUID() },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "performance_architecture",
    targetId: session.performanceArchitecture.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

function syncCtoDecisionSlot(
  session: EngineeringSessionPayload,
  cto: CtoReviewDecision,
  now: string,
) {
  session.decisions = session.decisions.map((d) => {
    if (d.architect !== "cto") return d;
    return {
      ...d,
      status: cto.status,
      reason: `${cto.decision} — ${cto.rationale.slice(0, 180)}`,
      sources: cto.sources.map((s) => ({
        kind:
          s.kind === "software_architecture" ||
          s.kind === "backend_architecture" ||
          s.kind === "database_architecture" ||
          s.kind === "api_architecture" ||
          s.kind === "security_architecture" ||
          s.kind === "performance_architecture" ||
          s.kind === "scalability_architecture"
            ? ("session" as const)
            : (s.kind as
                | "domain_model"
                | "requirement"
                | "use_case"
                | "entity"
                | "session"),
        ref: s.ref,
      })),
      updatedAt: now,
      approvedAt: cto.approvedAt,
      version: cto.version,
      supersedes: cto.supersedes,
    };
  });
}

export async function runCtoReview(
  sessionId: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  if (row.status === "archived" || row.status === "superseded") {
    throw new Error("Cannot run CTO Review on an archived session.");
  }

  const session = parseSession(row.payload);
  for (const [label, status] of [
    ["Software Architect", session.softwareArchitecture?.status],
    ["Backend Architect", session.backendArchitecture?.status],
    ["Database Architect", session.databaseArchitecture?.status],
    ["API Architect", session.apiArchitecture?.status],
    ["Security Architect", session.securityArchitecture?.status],
    ["Performance Architect", session.performanceArchitecture?.status],
    ["Scalability Architect", session.scalabilityArchitecture?.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(
        `CTO Review Board requires an approved ${label} decision.`,
      );
    }
  }
  if (session.status !== "draft" && session.status !== "review") {
    throw new Error(
      "CTO Review can only run while the session is draft or in review.",
    );
  }

  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId: row.projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approvedDm || !approvedReq || !approvedUc) {
    throw new Error(
      "CTO Review requires approved Domain Model, Requirements, and Use Cases packages.",
    );
  }

  const cto = buildCtoReviewDecision({
    sessionId: session.id,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    softwareArchitecture: session.softwareArchitecture!,
    backendArchitecture: session.backendArchitecture!,
    databaseArchitecture: session.databaseArchitecture!,
    apiArchitecture: session.apiArchitecture!,
    securityArchitecture: session.securityArchitecture!,
    performanceArchitecture: session.performanceArchitecture!,
    scalabilityArchitecture: session.scalabilityArchitecture!,
    previous: session.ctoReview,
  });

  const now = new Date().toISOString();
  session.ctoReview = cto;
  syncCtoDecisionSlot(session, cto, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action: "updated",
    note: `CTO Review → ${cto.governance}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "updated",
    actor: "cto-review",
    targetType: "cto_review",
    targetId: cto.id,
    note: cto.decision,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function transitionCtoReview(
  sessionId: string,
  to: PackageStatus,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("engineering", row.projectId);
  const session = parseSession(row.payload);
  if (!session.ctoReview) {
    throw new Error("Run CTO Review before changing decision status.");
  }

  const from = session.ctoReview.status;
  assertTransition(from, to);

  if (to === "approved") {
    if (
      session.ctoReview.governance === "blocked" ||
      session.ctoReview.governance === "reject"
    ) {
      throw new Error(
        `Cannot approve CTO Review while governance is ${session.ctoReview.governance}.`,
      );
    }
    if (session.ctoReview.blockingIssues.length > 0 && session.ctoReview.governance !== "approve") {
      throw new Error(
        `Cannot approve CTO Review: ${session.ctoReview.blockingIssues.length} blocking issue(s) and governance is ${session.ctoReview.governance}.`,
      );
    }
  }

  const now = new Date().toISOString();
  session.ctoReview = {
    ...session.ctoReview,
    status: to,
    updatedAt: now,
    approvedAt: to === "approved" ? now : session.ctoReview.approvedAt,
    history: [
      ...session.ctoReview.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Decision ${from} → ${to}`,
        createdAt: now,
      },
    ],
  };
  syncCtoDecisionSlot(session, session.ctoReview, now);
  session.updatedAt = now;
  session.history = appendHistory(session.history, {
    action:
      to === "approved"
        ? "approved"
        : to === "archived"
          ? "archived"
          : "reviewed",
    note: `CTO Review ${from} → ${to}`,
    createdAt: now,
  });
  session.audit = appendAudit(session.audit, {
    action: "transitioned",
    actor: "cto-review",
    targetType: "cto_review",
    targetId: session.ctoReview.id,
    note: `${from} → ${to}`,
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}

export async function commentCtoReview(
  sessionId: string,
  body: string,
): Promise<EngineeringSessionPayload | null> {
  const row = await prisma.engineeringSession.findUnique({
    where: { id: sessionId },
  });
  if (!row || !body.trim()) return null;
  const session = parseSession(row.payload);
  if (!session.ctoReview) {
    throw new Error("Run CTO Review before commenting.");
  }

  const now = new Date().toISOString();
  session.ctoReview = {
    ...session.ctoReview,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.ctoReview.comments,
    ].slice(0, 100),
    history: [
      ...session.ctoReview.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  session.updatedAt = now;
  session.audit = appendAudit(session.audit, {
    action: "commented",
    actor: "reviewer",
    targetType: "cto_review",
    targetId: session.ctoReview.id,
    note: body.trim().slice(0, 120),
    createdAt: now,
  });

  await prisma.engineeringSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(session) },
  });
  return session;
}
