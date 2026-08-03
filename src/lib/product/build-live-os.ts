import type {
  ActivityCategory,
  ActivityEvent,
  ConversationMessage,
  LifecycleStage,
  LiveOsOverview,
  LiveSearchHit,
  LiveWorker,
  ModulePulse,
  NotificationItem,
  SystemHealth,
} from "./types";

type SessionLite = {
  status: string;
  version: number;
  approvedAt?: Date | string | null;
  createdAt?: Date | string | null;
} | null;

function isApprovedOrDone(status: string | null | undefined): boolean {
  if (!status) return false;
  return status === "approved" || status === "completed";
}

function isRunning(status: string | null | undefined): boolean {
  return status === "running";
}

function elapsedFrom(at: string | null | undefined, nowMs: number): number | null {
  if (!at) return null;
  const t = new Date(at).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, nowMs - t);
}

function categorize(title: string, source: string): ActivityCategory {
  const t = `${title} ${source}`.toLowerCase();
  if (t.includes("recover")) return "recovery";
  if (t.includes("knowledge") || t.includes("memory")) return "knowledge";
  if (t.includes("product") || t.includes("deploy") || t.includes("readiness"))
    return "production";
  if (t.includes("implement") || t.includes("sprint") || t.includes("factory"))
    return "implementation";
  if (t.includes("package") || t.includes("github") || t.includes("cursor") || t.includes("claude"))
    return "package";
  if (t.includes("review") || t.includes("message") || t.includes("notify") || t.includes("assign"))
    return "ai_message";
  if (t.includes("engineer")) return "engineering";
  if (t.includes("requirement")) return "requirements";
  if (t.includes("blueprint") || t.includes("approv")) return "blueprint";
  if (t.includes("valid") || t.includes("qa") || t.includes("test")) return "validation";
  return "system";
}

function toneFor(title: string, detail: string): NotificationItem["tone"] {
  const t = `${title} ${detail}`.toLowerCase();
  if (t.includes("fail") || t.includes("reject") || t.includes("block") || t.includes("error"))
    return "bad";
  if (t.includes("warn") || t.includes("waiting") || t.includes("review")) return "warn";
  if (t.includes("approv") || t.includes("complete") || t.includes("pass") || t.includes("ready"))
    return "ok";
  if (t.includes("running") || t.includes("start") || t.includes("assign")) return "live";
  return "neutral";
}

export type LiveOsInputs = {
  projectId: string;
  startupName: string;
  projectStatus: string;
  nowMs?: number;
  sessions: {
    requirements: SessionLite;
    domain: SessionLite;
    engineering: SessionLite;
    aiFactory: SessionLite;
    implementation: SessionLite;
    production: SessionLite;
    controlCenter: SessionLite;
    executionOs: SessionLite;
    knowledgeGraph: SessionLite;
  };
  controlCenter: {
    blockingIssues: string[];
    snapshot: {
      workers?: Array<{
        id: string;
        name: string;
        status: string;
        currentTask: string | null;
        canAct: boolean;
        gateReason: string;
      }>;
      timeline?: Array<{
        id: string;
        at: string;
        actor: string;
        action: string;
        detail: string;
      }>;
      communicationBus?: Array<{
        id?: string;
        from: string;
        to: string;
        kind: string;
        payloadSummary: string;
        at: string;
      }>;
      risks?: Array<{ title: string; detail: string; severity: string }>;
      recovery?: {
        nextAction: string | null;
        lastSprintName: string | null;
        remainingTaskIds: string[];
        resumeInstructions?: string[];
      } | null;
      mvp?: {
        answer: string | null;
        blockers: string[];
        remainingTasks?: number;
      } | null;
      sprintMonitor?: Array<{
        id: string;
        name: string;
        status: string;
        percent: number;
        blockedBy: string | null;
      }>;
      dependencyBlocks?: Array<{
        sprintName: string;
        waitingOn: string;
      }>;
    } | null;
    history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  } | null;
  executionOs: {
    blockingIssues: string[];
    snapshot: {
      workers?: Array<{
        id: string;
        name: string;
        state: string;
        currentTask: string | null;
        responsibility: string;
        waitingOn: string | null;
        canActAutonomously: boolean;
        lastMessageAt: string | null;
      }>;
      bus?: Array<{
        id: string;
        from: string;
        to: string;
        type: string;
        payload: string;
        sprintName: string | null;
        searchableText: string;
        at: string;
      }>;
      timeline?: Array<{
        id: string;
        at: string;
        actor: string;
        action: string;
        detail: string;
      }>;
      recovery?: {
        active: {
          lastSprintName: string | null;
          remainingTaskIds: string[];
          resumeInstructions: string[];
        } | null;
        engineStatus?: string;
      } | null;
      metrics?: { collaborationScore?: number; failures?: number } | null;
      sprintStatus?: {
        currentSprintName: string | null;
      } | null;
    } | null;
    history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  } | null;
  aiFactory: {
    blockingIssues: string[];
    softWarnings?: string[];
    snapshot: {
      workers?: Array<{
        id: string;
        name: string;
        status: string;
        currentSprintId: string | null;
        currentTaskId: string | null;
        currentFile: string | null;
        reviewStatus: string;
      }>;
      workspaceState?: {
        currentSprintName: string | null;
        currentTaskTitle: string | null;
        currentFile: string | null;
        validationSummary: string;
        blockedTaskIds: string[];
        estimatedCompletionPercent: number;
      } | null;
      timeline?: Array<{
        id: string;
        at: string;
        kind: string;
        detail: string;
      }>;
      recovery?: {
        resumeInstructions?: string[];
        lastSprintId?: string | null;
        lastFile?: string | null;
      } | null;
      liveValidation?: Array<{
        id: string;
        kind: string;
        result: string;
        detail: string;
        at: string;
      }>;
    } | null;
    history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  } | null;
  production: {
    blockingIssues: string[];
    snapshot: {
      readiness?: {
        score: number;
        pass: boolean;
        dimensions: Array<{
          id: string;
          label: string;
          score: number;
          note: string;
        }>;
        explanation: string;
      } | null;
      validation?: {
        issues: Array<{ severity: string; message: string }>;
      } | null;
    } | null;
    history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  } | null;
  knowledge: {
    blockingIssues: string[];
    memoryStats: {
      version: number;
      nodeCount: number;
      edgeCount: number;
      projectCount: number;
    };
    snapshot: {
      patterns?: Array<{
        id: string;
        name: string;
        category: string;
        occurrences: number;
        successRate: number | null;
        recommendation: string;
      }>;
      nodes?: Array<{
        id: string;
        kind: string;
        label: string;
        projectName: string | null;
        tags: string[];
      }>;
      reusableBlocks?: Array<{
        id: string;
        name: string;
        summary?: string;
        category?: string;
      }>;
      searchIndex?: Array<{
        id: string;
        kind: string;
        label: string;
        snippet: string;
        projectName?: string | null;
      }>;
      stats?: { patternCount?: number } | null;
    } | null;
    history: Array<{ id: string; action: string; note: string; createdAt: string }>;
  } | null;
  requirementsLabels?: string[];
  entityLabels?: string[];
  useCaseLabels?: string[];
};

function buildLifecycle(input: LiveOsInputs): LifecycleStage[] {
  const s = input.sessions;
  const blueprintDone =
    input.projectStatus === "blueprint_ready" ||
    Boolean(input.startupName);
  const reqDone = isApprovedOrDone(s.requirements?.status);
  const domainDone = isApprovedOrDone(s.domain?.status);
  const engDone = isApprovedOrDone(s.engineering?.status);
  const implRunning =
    isRunning(s.aiFactory?.status) ||
    isRunning(s.implementation?.status) ||
    isApprovedOrDone(s.aiFactory?.status) ||
    isApprovedOrDone(s.implementation?.status);
  const prodReady =
    input.production?.snapshot?.readiness?.pass === true ||
    isApprovedOrDone(s.production?.status);

  const stages: Omit<LifecycleStage, "active">[] = [
    {
      id: "created",
      label: "Project Created",
      done: true,
      statusLabel: "Created",
      hrefMode: null,
    },
    {
      id: "blueprint",
      label: "Blueprint Approved",
      done: blueprintDone,
      statusLabel: blueprintDone ? "Ready" : input.projectStatus,
      hrefMode: "studio",
    },
    {
      id: "requirements",
      label: "Requirements Approved",
      done: reqDone,
      statusLabel: s.requirements?.status ?? "missing",
      hrefMode: "requirements",
    },
    {
      id: "domain",
      label: "Domain Generated",
      done: domainDone,
      statusLabel: s.domain?.status ?? "missing",
      hrefMode: "domain_model",
    },
    {
      id: "engineering",
      label: "Engineering Approved",
      done: engDone,
      statusLabel: s.engineering?.status ?? "missing",
      hrefMode: "engineering",
    },
    {
      id: "implementation",
      label: "Implementation Running",
      done: implRunning,
      statusLabel:
        s.aiFactory?.status ?? s.implementation?.status ?? "not started",
      hrefMode: "ai_factory",
    },
    {
      id: "production",
      label: "Production Ready",
      done: prodReady,
      statusLabel: prodReady
        ? "Ready"
        : (s.production?.status ?? "not started"),
      hrefMode: "production_factory",
    },
  ];

  const firstIncomplete = stages.findIndex((st) => !st.done);
  return stages.map((st, i) => ({
    ...st,
    active: firstIncomplete === -1 ? i === stages.length - 1 : i === firstIncomplete,
  }));
}

function pushEvent(
  list: ActivityEvent[],
  ev: ActivityEvent,
) {
  list.push(ev);
}

export function buildLiveOsOverview(input: LiveOsInputs): LiveOsOverview {
  const nowMs = input.nowMs ?? Date.now();
  const lifecycle = buildLifecycle(input);
  const activity: ActivityEvent[] = [];
  const conversations: ConversationMessage[] = [];
  const workers: LiveWorker[] = [];

  const cc = input.controlCenter?.snapshot;
  const eos = input.executionOs?.snapshot;
  const af = input.aiFactory?.snapshot;

  // Workers — Execution OS preferred (richest), then CC, then Factory
  if (eos?.workers?.length) {
    eos.workers.forEach((w, idx) => {
      workers.push({
        id: `eos:${w.id}`,
        name: w.name,
        source: "execution_os",
        status: w.state,
        currentTask: w.currentTask,
        currentModule: w.responsibility || "Execution OS",
        elapsedMs:
          w.state === "running" || w.state === "review"
            ? elapsedFrom(w.lastMessageAt, nowMs)
            : null,
        lastCompletedAction: null,
        queuePosition: w.state === "waiting" || w.state === "blocked" ? idx + 1 : null,
        dependencies: w.waitingOn ? [w.waitingOn] : [],
        expectedNext: w.canActAutonomously
          ? "Continue autonomous work"
          : w.waitingOn
            ? `Waiting on ${w.waitingOn}`
            : null,
        canAct: w.canActAutonomously,
        lastAt: w.lastMessageAt,
      });
    });
  } else if (cc?.workers?.length) {
    cc.workers.forEach((w, idx) => {
      workers.push({
        id: `cc:${w.id}`,
        name: w.name,
        source: "control_center",
        status: w.status,
        currentTask: w.currentTask,
        currentModule: "Control Center",
        elapsedMs: null,
        lastCompletedAction: null,
        queuePosition: w.status === "waiting" || w.status === "blocked" ? idx + 1 : null,
        dependencies: [],
        expectedNext: w.canAct ? "Can act" : w.gateReason || null,
        canAct: w.canAct,
        lastAt: null,
      });
    });
  }

  if (af?.workers?.length) {
    af.workers.forEach((w, idx) => {
      const existing = workers.find(
        (x) => x.name.toLowerCase() === w.name.toLowerCase(),
      );
      if (existing) {
        if (!existing.currentTask && w.currentFile) {
          existing.currentTask = w.currentFile;
        }
        if (!existing.currentModule) {
          existing.currentModule = w.currentSprintId ?? "AI Factory";
        }
        return;
      }
      workers.push({
        id: `af:${w.id}`,
        name: w.name,
        source: "ai_factory",
        status: w.status,
        currentTask: w.currentTaskId ?? w.currentFile,
        currentModule: w.currentSprintId ?? "AI Factory",
        elapsedMs: null,
        lastCompletedAction:
          w.reviewStatus !== "n/a" ? `Review: ${w.reviewStatus}` : null,
        queuePosition: w.status === "blocked" ? idx + 1 : null,
        dependencies: [],
        expectedNext:
          w.status === "active"
            ? "Continue implementation"
            : w.reviewStatus === "pending"
              ? "Awaiting review"
              : null,
        canAct: w.status === "active",
        lastAt: null,
      });
    });
  }

  // Enrich last completed from timelines (per actor)
  const lastByActor = new Map<string, string>();
  for (const ev of eos?.timeline ?? []) {
    lastByActor.set(String(ev.actor).toLowerCase(), ev.action);
  }
  for (const ev of cc?.timeline ?? []) {
    lastByActor.set(String(ev.actor).toLowerCase(), ev.action);
  }
  for (const w of workers) {
    const key = w.name.toLowerCase().split(/\s+/)[0] ?? w.id;
    const hit = lastByActor.get(key) ?? lastByActor.get(w.id.replace(/^[^:]+:/, ""));
    if (hit && !w.lastCompletedAction) w.lastCompletedAction = hit;
  }

  // Timelines → activity
  for (const ev of cc?.timeline ?? []) {
    pushEvent(activity, {
      id: `cc-tl-${ev.id}`,
      at: ev.at,
      category: categorize(ev.action, "control_center"),
      title: ev.action,
      detail: ev.detail,
      actor: String(ev.actor),
      source: "control_center",
      hrefMode: "control_center",
    });
  }
  for (const ev of eos?.timeline ?? []) {
    pushEvent(activity, {
      id: `eos-tl-${ev.id}`,
      at: ev.at,
      category: categorize(ev.action, "execution_os"),
      title: ev.action,
      detail: ev.detail,
      actor: String(ev.actor),
      source: "execution_os",
      hrefMode: "execution_os",
    });
  }
  for (const ev of af?.timeline ?? []) {
    pushEvent(activity, {
      id: `af-tl-${ev.id}`,
      at: ev.at,
      category: categorize(ev.kind, "ai_factory"),
      title: ev.kind.replace(/_/g, " "),
      detail: ev.detail,
      actor: "factory",
      source: "ai_factory",
      hrefMode: "ai_factory",
    });
  }

  // Bus messages
  for (const m of eos?.bus ?? []) {
    conversations.push({
      id: m.id,
      at: m.at,
      from: m.from,
      to: String(m.to),
      type: m.type,
      payload: m.payload,
      sprintName: m.sprintName,
      searchableText: m.searchableText,
    });
    pushEvent(activity, {
      id: `eos-bus-${m.id}`,
      at: m.at,
      category: "ai_message",
      title: `${m.from} → ${m.to}: ${m.type}`,
      detail: m.payload,
      actor: m.from,
      source: "execution_os",
      hrefMode: "execution_os",
    });
  }
  for (const m of cc?.communicationBus ?? []) {
    const id = m.id ?? `cc-bus-${m.at}-${m.from}-${m.kind}`;
    conversations.push({
      id,
      at: m.at,
      from: m.from,
      to: String(m.to),
      type: m.kind,
      payload: m.payloadSummary,
      sprintName: null,
      searchableText: `${m.from} ${m.to} ${m.kind} ${m.payloadSummary}`,
    });
    pushEvent(activity, {
      id: `cc-bus-${id}`,
      at: m.at,
      category: "ai_message",
      title: `${m.from} → ${m.to}: ${m.kind}`,
      detail: m.payloadSummary,
      actor: m.from,
      source: "control_center",
      hrefMode: "control_center",
    });
  }

  // Validation events
  for (const v of af?.liveValidation ?? []) {
    pushEvent(activity, {
      id: `af-val-${v.id}`,
      at: v.at,
      category: "validation",
      title: `Validation ${v.kind}: ${v.result}`,
      detail: v.detail,
      actor: "qa",
      source: "ai_factory",
      hrefMode: "ai_factory",
    });
  }

  // Session history tails
  const histSources: Array<{
    rows: Array<{ id: string; action: string; note: string; createdAt: string }>;
    source: string;
    mode: string;
  }> = [
    {
      rows: input.controlCenter?.history ?? [],
      source: "control_center",
      mode: "control_center",
    },
    {
      rows: input.executionOs?.history ?? [],
      source: "execution_os",
      mode: "execution_os",
    },
    {
      rows: input.aiFactory?.history ?? [],
      source: "ai_factory",
      mode: "ai_factory",
    },
    {
      rows: input.production?.history ?? [],
      source: "production",
      mode: "production_factory",
    },
    {
      rows: input.knowledge?.history ?? [],
      source: "knowledge",
      mode: "knowledge_graph",
    },
  ];
  for (const h of histSources) {
    for (const row of h.rows.slice(0, 40)) {
      pushEvent(activity, {
        id: `${h.source}-hist-${row.id}`,
        at: row.createdAt,
        category: categorize(row.action, h.source),
        title: row.action,
        detail: row.note,
        actor: "system",
        source: h.source,
        hrefMode: h.mode,
      });
    }
  }

  activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  conversations.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  // Last completed for workers from recent activity by actor
  for (const w of workers) {
    if (w.lastCompletedAction) continue;
    const name = w.name.toLowerCase();
    const hit = activity.find(
      (a) =>
        a.actor.toLowerCase().includes(name.split(/\s+/)[0] ?? "") ||
        name.includes(a.actor.toLowerCase()),
    );
    if (hit) w.lastCompletedAction = hit.title;
  }

  const notifications: NotificationItem[] = activity
    .filter((a) => {
      const t = `${a.title} ${a.detail}`.toLowerCase();
      return (
        t.includes("approv") ||
        t.includes("fail") ||
        t.includes("review") ||
        t.includes("complete") ||
        t.includes("reject") ||
        t.includes("ready") ||
        t.includes("block") ||
        t.includes("recover") ||
        a.category === "ai_message" ||
        a.category === "validation"
      );
    })
    .slice(0, 60)
    .map((a) => ({
      id: `n-${a.id}`,
      at: a.at,
      title: a.title,
      detail: a.detail,
      tone: toneFor(a.title, a.detail),
      hrefMode: a.hrefMode,
      readHint: false,
    }));

  const blockers = [
    ...(input.controlCenter?.blockingIssues ?? []),
    ...(cc?.mvp?.blockers ?? []),
    ...(cc?.risks
      ?.filter((r) => r.severity === "high" || r.severity === "critical")
      .map((r) => r.title) ?? []),
    ...(input.executionOs?.blockingIssues ?? []),
    ...(input.aiFactory?.blockingIssues ?? []),
    ...(af?.workspaceState?.blockedTaskIds?.length
      ? [`${af.workspaceState.blockedTaskIds.length} blocked factory tasks`]
      : []),
  ];
  const uniqueBlockers = [...new Set(blockers)].slice(0, 12);

  const activeLifecycle = lifecycle.find((l) => l.active && !l.done);
  const eosResume = eos?.recovery?.active?.resumeInstructions?.[0] ?? null;
  const afResume = af?.recovery?.resumeInstructions?.[0] ?? null;
  const nextAction =
    cc?.recovery?.nextAction ||
    eosResume ||
    afResume ||
    cc?.mvp?.answer ||
    uniqueBlockers[0] ||
    (activeLifecycle
      ? `Advance: ${activeLifecycle.label}`
      : "Monitor live execution — no open next step recorded.");

  const nextActionMode =
    activeLifecycle?.hrefMode ??
    (uniqueBlockers.length ? "control_center" : "control_center");

  const currentSprint =
    af?.workspaceState?.currentSprintName ||
    eos?.sprintStatus?.currentSprintName ||
    cc?.sprintMonitor?.find((s) => s.status === "running")?.name ||
    cc?.recovery?.lastSprintName ||
    eos?.recovery?.active?.lastSprintName ||
    null;

  const currentExecution =
    af?.workspaceState?.currentTaskTitle ||
    af?.workspaceState?.currentFile ||
    workers.find((w) =>
      ["working", "running", "active", "review"].includes(w.status),
    )?.currentTask ||
    null;

  const recoveryState = eos?.recovery?.active
    ? `Recovery armed · ${eos.recovery.engineStatus ?? "active"}`
    : af?.recovery?.resumeInstructions?.length
      ? "Factory resume available"
      : cc?.recovery?.remainingTaskIds?.length
        ? `${cc.recovery.remainingTaskIds.length} tasks remaining to resume`
        : "Idle";

  const validationSummary =
    af?.workspaceState?.validationSummary ||
    (af?.liveValidation?.length
      ? `${af.liveValidation.filter((v) => v.result === "PASS").length}/${af.liveValidation.length} checks passed`
      : null);

  const readiness = input.production?.snapshot?.readiness?.dimensions ?? [];
  const productionReady =
    input.production?.snapshot?.readiness?.pass ?? null;
  const productionScore =
    input.production?.snapshot?.readiness?.score ?? null;

  const modules: ModulePulse[] = [
    {
      id: "requirements",
      label: "Requirements",
      status: input.sessions.requirements?.status ?? null,
      version: input.sessions.requirements?.version ?? null,
      blocking: [],
      hrefMode: "requirements",
    },
    {
      id: "domain",
      label: "Domain",
      status: input.sessions.domain?.status ?? null,
      version: input.sessions.domain?.version ?? null,
      blocking: [],
      hrefMode: "domain_model",
    },
    {
      id: "engineering",
      label: "Engineering",
      status: input.sessions.engineering?.status ?? null,
      version: input.sessions.engineering?.version ?? null,
      blocking: [],
      hrefMode: "engineering",
    },
    {
      id: "control_center",
      label: "Control Center",
      status: input.sessions.controlCenter?.status ?? null,
      version: input.sessions.controlCenter?.version ?? null,
      blocking: input.controlCenter?.blockingIssues ?? [],
      hrefMode: "control_center",
    },
    {
      id: "execution_os",
      label: "Execution OS",
      status: input.sessions.executionOs?.status ?? null,
      version: input.sessions.executionOs?.version ?? null,
      blocking: input.executionOs?.blockingIssues ?? [],
      hrefMode: "execution_os",
    },
    {
      id: "ai_factory",
      label: "AI Factory",
      status: input.sessions.aiFactory?.status ?? null,
      version: input.sessions.aiFactory?.version ?? null,
      blocking: input.aiFactory?.blockingIssues ?? [],
      hrefMode: "ai_factory",
    },
    {
      id: "production",
      label: "Production",
      status: input.sessions.production?.status ?? null,
      version: input.sessions.production?.version ?? null,
      blocking: input.production?.blockingIssues ?? [],
      hrefMode: "production_factory",
    },
    {
      id: "knowledge",
      label: "Knowledge",
      status: input.sessions.knowledgeGraph?.status ?? null,
      version: input.sessions.knowledgeGraph?.version ?? null,
      blocking: input.knowledge?.blockingIssues ?? [],
      hrefMode: "knowledge_graph",
    },
  ];

  const workersOnline = workers.filter((w) =>
    ["working", "running", "active", "review", "waiting"].includes(w.status),
  ).length;
  const projectsRunning = [
    input.sessions.controlCenter?.status,
    input.sessions.executionOs?.status,
    input.sessions.aiFactory?.status,
    input.sessions.implementation?.status,
  ].filter((s) => s === "running").length;
  const queueLength =
    (cc?.dependencyBlocks?.length ?? 0) +
    workers.filter((w) => w.status === "waiting" || w.status === "blocked")
      .length;

  const systemHealth: SystemHealth = (() => {
    if (uniqueBlockers.length > 3 || workers.some((w) => w.status === "failed"))
      return { label: "Degraded", tone: "bad" };
    if (uniqueBlockers.length > 0 || queueLength > 0)
      return { label: "Attention", tone: "warn" };
    if (workersOnline > 0 || projectsRunning > 0)
      return { label: "Live", tone: "live" };
    if (productionReady) return { label: "Ready", tone: "ok" };
    return { label: "Idle", tone: "neutral" };
  })();

  const kgNodes = input.knowledge?.snapshot?.nodes ?? [];
  const patterns = input.knowledge?.snapshot?.patterns ?? [];
  const connectedProjects = [
    ...new Set(
      kgNodes
        .map((n) => n.projectName)
        .filter((x): x is string => Boolean(x)),
    ),
  ].slice(0, 24);
  const reusableModules =
    (input.knowledge?.snapshot?.reusableBlocks?.length
      ? input.knowledge.snapshot.reusableBlocks.map((b) => ({
          id: b.id,
          label: b.name,
          tags: b.category ? [b.category] : [],
        }))
      : null) ??
    kgNodes
      .filter(
        (n) =>
          n.kind === "reusable_block" ||
          n.kind === "module" ||
          n.tags.includes("reusable"),
      )
      .slice(0, 40)
      .map((n) => ({ id: n.id, label: n.label, tags: n.tags }));

  const searchIndex: LiveSearchHit[] = [];
  searchIndex.push({
    id: `project-${input.projectId}`,
    kind: "project",
    label: input.startupName,
    snippet: `Status: ${input.projectStatus}`,
    hrefMode: "command_center",
  });
  for (const label of input.requirementsLabels ?? []) {
    searchIndex.push({
      id: `req-${label}`,
      kind: "requirement",
      label,
      snippet: "Requirement",
      hrefMode: "requirements",
    });
  }
  for (const label of input.entityLabels ?? []) {
    searchIndex.push({
      id: `ent-${label}`,
      kind: "entity",
      label,
      snippet: "Domain entity",
      hrefMode: "domain_model",
    });
  }
  for (const label of input.useCaseLabels ?? []) {
    searchIndex.push({
      id: `uc-${label}`,
      kind: "use_case",
      label,
      snippet: "Use case",
      hrefMode: "use_cases",
    });
  }
  for (const m of modules) {
    searchIndex.push({
      id: `mod-${m.id}`,
      kind: "module",
      label: m.label,
      snippet: m.status ? `Status: ${m.status}` : "No session",
      hrefMode: m.hrefMode,
    });
  }
  for (const w of workers) {
    searchIndex.push({
      id: `w-${w.id}`,
      kind: "worker",
      label: w.name,
      snippet: `${w.status}${w.currentTask ? ` — ${w.currentTask}` : ""}`,
      hrefMode:
        w.source === "execution_os"
          ? "execution_os"
          : w.source === "ai_factory"
            ? "ai_factory"
            : "control_center",
    });
  }
  for (const c of conversations.slice(0, 80)) {
    searchIndex.push({
      id: `msg-${c.id}`,
      kind: "message",
      label: `${c.from} → ${c.to}: ${c.type}`,
      snippet: c.payload.slice(0, 140),
      hrefMode: "conversations",
    });
  }
  for (const n of kgNodes.slice(0, 80)) {
    searchIndex.push({
      id: `kg-${n.id}`,
      kind: "knowledge",
      label: n.label,
      snippet: `${n.kind}${n.projectName ? ` · ${n.projectName}` : ""}`,
      hrefMode: "knowledge_graph",
    });
  }
  for (const a of activity.slice(0, 80)) {
    searchIndex.push({
      id: `act-${a.id}`,
      kind: "activity",
      label: a.title,
      snippet: a.detail.slice(0, 140),
      hrefMode: a.hrefMode,
    });
  }
  for (const hit of input.knowledge?.snapshot?.searchIndex ?? []) {
    searchIndex.push({
      id: `kgs-${hit.id}`,
      kind: "knowledge",
      label: hit.label,
      snippet: hit.snippet,
      hrefMode: "knowledge_graph",
    });
  }

  return {
    projectId: input.projectId,
    startupName: input.startupName,
    projectStatus: input.projectStatus,
    fetchedAt: new Date(nowMs).toISOString(),
    lifecycle,
    nextAction,
    nextActionMode,
    blockers: uniqueBlockers,
    currentSprint,
    currentExecution,
    recoveryState,
    validationSummary,
    productionReady,
    productionScore,
    readiness,
    workers,
    workersOnline,
    projectsRunning,
    queueLength,
    systemHealth,
    activity: activity.slice(0, 200),
    notifications,
    conversations: conversations.slice(0, 200),
    modules,
    searchIndex,
    knowledge: {
      nodeCount: input.knowledge?.memoryStats.nodeCount ?? 0,
      edgeCount: input.knowledge?.memoryStats.edgeCount ?? 0,
      patternCount:
        input.knowledge?.snapshot?.stats?.patternCount ?? patterns.length,
      projectCount: input.knowledge?.memoryStats.projectCount ?? 0,
      patterns: patterns.slice(0, 40).map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        occurrences: p.occurrences,
        successRate: p.successRate,
        recommendation: p.recommendation,
      })),
      connectedProjects,
      reusableModules,
    },
    replay: activity
      .slice()
      .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
      .slice(0, 200),
  };
}
