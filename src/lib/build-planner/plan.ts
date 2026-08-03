import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { CtoReviewDecision } from "@/lib/engineering/cto-review/types";
import type { EngineeringSessionPayload } from "@/lib/engineering/types";
import {
  buildDependencyMatrix,
  buildExecutionGraph,
  buildParallelGroups,
  computeCriticalPath,
  detectCircularPackages,
} from "./graph";
import type {
  BottleneckFinding,
  BuildPhase,
  BuildPlanPayload,
  BuildPlannerSignals,
  BuildValidationIssue,
  EffortEstimate,
  Milestone,
  ResourceNeed,
  RiskTimelineItem,
} from "./types";
import { BUILD_PACKAGES } from "./types";

export function buildBuildPlan(input: {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
  previous: BuildPlanPayload | null;
}): BuildPlanPayload {
  assertApprovedInputs(input);

  const createdAt = new Date().toISOString();
  const signals = analyzeSignals(input);
  const { nodes, edges } = buildExecutionGraph();
  const dependencyMatrix = buildDependencyMatrix(nodes);
  const criticalPath = computeCriticalPath(nodes);
  const parallelGroups = buildParallelGroups(nodes);
  const phases = buildPhases(signals);
  const milestones = buildMilestones(phases);
  const effort = phases.map((p) => ({
    phaseId: p.id,
    storyPoints: p.storyPoints,
    complexity: p.complexity,
    durationDays: p.durationDays,
    risk: p.risk,
  }));
  const riskTimeline = buildRiskTimeline(phases, signals, input.ctoReview);
  const bottlenecks = detectBottlenecks(criticalPath, parallelGroups, signals);
  const resources = estimateResources(phases, signals);
  const validation = validatePlan({
    nodes,
    phases,
    signals,
    domainModel: input.domainModel,
    engineeringSession: input.engineeringSession,
    ctoReview: input.ctoReview,
  });
  const executionReadiness = computeReadiness(signals, validation);

  return {
    id: input.previous?.id ?? input.id,
    projectId: input.projectId,
    startupName: input.startupName,
    version: input.version,
    status: "draft",
    engineeringSessionId: input.engineeringSession.id,
    engineeringSessionVersion: input.engineeringSession.version,
    ctoReviewId: input.ctoReview.id,
    executionGraph: { nodes, edges },
    dependencyMatrix,
    criticalPath,
    parallelGroups,
    phases,
    milestones,
    effort,
    riskTimeline,
    bottlenecks,
    resources,
    executionReadiness,
    validation,
    signals,
    evidence: [
      `CTO ${signals.ctoGovernance} · confidence ${signals.ctoConfidence} · readiness ${signals.ctoReadiness}`,
      `Domain: ${signals.entityCount} entities / ${signals.useCaseCount} use cases / ${signals.boundedContextCount} contexts`,
      `Engineering: ${signals.softwarePatterns.join("+") || "n/a"} · ${signals.backendFramework} · ${signals.database} · ${signals.apiStyle}`,
      `Critical path: ${criticalPath.join(" → ")}`,
      `Phases: ${phases.length} · readiness ${executionReadiness}`,
    ],
    dependencies: [
      `engineering-session:${input.engineeringSession.id}@v${input.engineeringSession.version}`,
      `cto-review:${input.ctoReview.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    reviewNotes: [
      "Build Planner orchestrates execution order only — it does not choose technology",
      "Product Generator must consume this approved plan without re-planning",
      ...validation
        .filter((v) => v.severity === "warning")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated Build Plan v${input.version}`
          : `Created Build Plan v${input.version}`,
        createdAt,
      },
    ],
    audit: [
      ...(input.previous?.audit ?? []).slice(-80),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "updated" : "created",
        actor: "build-planner",
        targetType: "build_plan",
        targetId: input.previous?.id ?? input.id,
        note: `Build Plan v${input.version}`,
        createdAt,
      },
    ],
    diff: {
      fromVersion: input.previous?.version ?? null,
      toVersion: input.version,
      summary: input.previous
        ? `Diff v${input.previous.version} → v${input.version}`
        : `Initial Build Plan v${input.version}`,
    },
    createdAt: input.previous?.createdAt ?? createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

function assertApprovedInputs(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
}) {
  if (input.requirements.status !== "approved") {
    throw new Error("Build Planner requires an approved Requirements Package.");
  }
  if (input.useCases.status !== "approved") {
    throw new Error("Build Planner requires an approved Use Cases Package.");
  }
  if (input.domainModel.status !== "approved") {
    throw new Error("Build Planner requires an approved Domain Model Package.");
  }
  if (input.engineeringSession.status !== "approved") {
    throw new Error("Build Planner requires an approved Engineering Session.");
  }
  if (input.ctoReview.status !== "approved") {
    throw new Error("Build Planner requires an approved CTO Review.");
  }
}

function analyzeSignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
}): BuildPlannerSignals {
  const dm = input.domainModel;
  const session = input.engineeringSession;
  return {
    entityCount: (dm.entities ?? []).length,
    relationshipCount: (dm.relationships ?? []).length,
    useCaseCount: (input.useCases.useCases ?? []).length,
    commandCount: (dm.commands ?? []).length,
    queryCount: (dm.queries ?? []).length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    highPriorityFrCount: (input.requirements.functional ?? []).filter(
      (f) => f.priority === "P0" || f.priority === "P1",
    ).length,
    softwarePatterns: [...(session.softwareArchitecture?.decision ?? [])],
    backendFramework: session.backendArchitecture?.framework ?? "n/a",
    database: session.databaseArchitecture?.database ?? "n/a",
    apiStyle: session.apiArchitecture?.apiStyle ?? "n/a",
    securityStrategy:
      session.securityArchitecture?.authentication.strategy ?? "n/a",
    peakRps: session.performanceArchitecture?.capacity.requestsPerSecond ?? 0,
    ctoGovernance: input.ctoReview.governance,
    ctoConfidence: input.ctoReview.confidenceScore,
    ctoReadiness: input.ctoReview.readiness.readiness,
    ctoRisk: input.ctoReview.riskScore,
  };
}

function buildPhases(signals: BuildPlannerSignals): BuildPhase[] {
  const scale =
    1 +
    Math.min(1.5, signals.entityCount / 20) +
    Math.min(1, signals.useCaseCount / 15) +
    (signals.softwarePatterns.includes("Microservices") ? 0.4 : 0);

  const mk = (
    order: number,
    name: string,
    packages: BuildPhase["packages"],
    basePoints: number,
    baseDays: number,
  ): BuildPhase => {
    const storyPoints = Math.max(3, Math.round(basePoints * scale));
    const durationDays = Math.max(2, Math.round(baseDays * scale));
    const complexity: BuildPhase["complexity"] =
      storyPoints >= 40 ? "high" : storyPoints >= 20 ? "medium" : "low";
    const risk: BuildPhase["risk"] =
      packages.includes("Deployment") || packages.includes("Security Hardening")
        ? "high"
        : complexity === "high"
          ? "medium"
          : "low";
    return {
      id: `PH-${String(order).padStart(3, "0")}`,
      name,
      order,
      packages,
      storyPoints,
      complexity,
      durationDays,
      risk,
    };
  };

  return [
    mk(1, "Core Infrastructure", ["Database", "Documentation"], 8, 4),
    mk(2, "Backend", ["Backend", "Authentication"], 21, 8),
    mk(3, "API", ["API", "Security Hardening"], 13, 6),
    mk(4, "Frontend", ["Frontend"], 21, 8),
    mk(5, "Testing", ["Testing", "Performance", "Monitoring"], 13, 5),
    mk(6, "Deployment", ["Deployment"], 8, 3),
  ];
}

function buildMilestones(phases: BuildPhase[]): Milestone[] {
  const names = [
    "Architecture Complete",
    "Backend Ready",
    "API Ready",
    "Frontend Ready",
    "QA Ready",
    "Release Candidate",
    "Production Ready",
  ];
  const list: Milestone[] = phases.map((p, i) => ({
    id: `MS-${String(i + 1).padStart(3, "0")}`,
    name: names[i] ?? `Milestone ${i + 1}`,
    afterPhaseId: p.id,
    summary: `Complete after ${p.name}`,
  }));
  list.push({
    id: `MS-${String(list.length + 1).padStart(3, "0")}`,
    name: "Production Ready",
    afterPhaseId: phases[phases.length - 1]?.id ?? "PH-006",
    summary: "All phases complete; execution plan ready for Product Generator",
  });
  return list;
}

function buildRiskTimeline(
  phases: BuildPhase[],
  signals: BuildPlannerSignals,
  cto: CtoReviewDecision,
): RiskTimelineItem[] {
  const items: RiskTimelineItem[] = [];
  let i = 1;
  const push = (
    kind: RiskTimelineItem["kind"],
    summary: string,
    phaseId: string | null,
    refs: string[] = [],
  ) => {
    items.push({
      id: `RT-${String(i).padStart(3, "0")}`,
      kind,
      summary,
      phaseId,
      refs,
    });
    i += 1;
  };

  if (cto.blockingIssues.length > 0) {
    push(
      "blocking",
      `CTO blocking issues remain in evidence (${cto.blockingIssues.length})`,
      null,
      cto.blockingIssues.slice(0, 3),
    );
  }
  if (signals.ctoRisk >= 60) {
    push(
      "critical",
      `Elevated CTO engineering risk score (${signals.ctoRisk})`,
      null,
      ["ctoRisk"],
    );
  }
  for (const p of phases) {
    if (p.risk === "high") {
      push("critical", `High-risk phase: ${p.name}`, p.id, [p.name]);
    }
    if (p.durationDays >= 8) {
      push("long_running", `Long-running phase: ${p.name} (~${p.durationDays}d)`, p.id, []);
    }
    if (p.storyPoints >= 30) {
      push("high_cost", `High-cost phase: ${p.name} (${p.storyPoints} pts)`, p.id, []);
    }
  }
  push(
    "dependency",
    "Deployment depends on Testing, Security Hardening, and Performance",
    phases.find((p) => p.name === "Deployment")?.id ?? null,
    ["Deployment"],
  );
  return items;
}

function detectBottlenecks(
  criticalPath: string[],
  parallelGroups: { packages: string[] }[],
  signals: BuildPlannerSignals,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];
  let i = 1;
  const push = (
    type: BottleneckFinding["type"],
    severity: BottleneckFinding["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    findings.push({
      id: `BB-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  if (criticalPath.includes("Backend")) {
    push(
      "critical_service",
      "high",
      "Backend sits on the critical path and serializes downstream API/Frontend work",
      ["Backend"],
    );
  }
  if (criticalPath.length >= 5) {
    push(
      "serial_chain",
      "medium",
      `Critical path length ${criticalPath.length} limits release concurrency`,
      criticalPath,
    );
  }
  const maxParallel = Math.max(...parallelGroups.map((g) => g.packages.length), 0);
  if (maxParallel <= 2) {
    push(
      "low_parallelism",
      "medium",
      "Parallel groups are narrow; few packages can run simultaneously",
      [],
    );
  }
  if (signals.softwarePatterns.includes("Microservices")) {
    push(
      "dependency_bottleneck",
      "medium",
      "Microservice posture increases cross-package coordination on the critical path",
      ["Microservices"],
    );
  }
  push(
    "single_point_of_failure",
    "medium",
    "Database package has no alternate predecessor — all backend work waits on it",
    ["Database"],
  );
  return findings;
}

function estimateResources(
  phases: BuildPhase[],
  signals: BuildPlannerSignals,
): ResourceNeed[] {
  const micro = signals.softwarePatterns.includes("Microservices");
  return phases.map((p) => {
    const hasFe = p.packages.includes("Frontend");
    const hasBe =
      p.packages.includes("Backend") ||
      p.packages.includes("API") ||
      p.packages.includes("Database");
    const hasQa = p.packages.includes("Testing");
    const hasDeploy = p.packages.includes("Deployment");
    return {
      phaseId: p.id,
      backendEngineers: hasBe ? (micro ? 3 : 2) : hasDeploy ? 1 : 1,
      frontendEngineers: hasFe ? 2 : 0,
      qaEngineers: hasQa ? 2 : p.order >= 4 ? 1 : 0,
      devops: hasDeploy || p.packages.includes("Monitoring") ? 2 : 1,
      aiEngineers: /ai|llm/i.test(signals.backendFramework) ? 1 : 0,
      designers: hasFe ? 1 : 0,
      product: p.order === 1 || hasDeploy ? 1 : 1,
    };
  });
}

function validatePlan(input: {
  nodes: ReturnType<typeof buildExecutionGraph>["nodes"];
  phases: BuildPhase[];
  signals: BuildPlannerSignals;
  domainModel: DomainModelPackagePayload;
  engineeringSession: EngineeringSessionPayload;
  ctoReview: CtoReviewDecision;
}): BuildValidationIssue[] {
  const issues: BuildValidationIssue[] = [];
  let i = 1;
  const push = (
    type: BuildValidationIssue["type"],
    severity: BuildValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `BPV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  for (const cycle of detectCircularPackages(input.nodes)) {
    push(
      "circular_dependency",
      "error",
      `Circular package dependency: ${cycle.join(" → ")}`,
      cycle,
    );
  }

  const packaged = new Set(input.phases.flatMap((p) => p.packages));
  for (const pkg of BUILD_PACKAGES) {
    if (!packaged.has(pkg)) {
      push(
        "missing_package",
        "error",
        `Build package ${pkg} is missing from phases`,
        [pkg],
      );
    }
  }

  const session = input.engineeringSession;
  for (const [label, status] of [
    ["Software", session.softwareArchitecture?.status],
    ["Backend", session.backendArchitecture?.status],
    ["Database", session.databaseArchitecture?.status],
    ["API", session.apiArchitecture?.status],
    ["Security", session.securityArchitecture?.status],
    ["Performance", session.performanceArchitecture?.status],
    ["Scalability", session.scalabilityArchitecture?.status],
  ] as const) {
    if (status !== "approved") {
      push(
        "unapproved_architect",
        "error",
        `${label} Architect decision is not approved`,
        [label],
      );
    }
  }

  if (input.ctoReview.status !== "approved") {
    push(
      "unapproved_architect",
      "error",
      "CTO Review is not approved",
      ["cto"],
    );
  }

  if ((input.domainModel.coverage?.coveragePercent ?? 0) < 80) {
    push(
      "missing_domain_coverage",
      "warning",
      `Domain coverage ${input.domainModel.coverage?.coveragePercent ?? 0}% is below 80%`,
      ["coverage"],
    );
  }

  // Impossible order: Deployment before Testing in phase order
  const testingOrder = input.phases.find((p) =>
    p.packages.includes("Testing"),
  )?.order;
  const deployOrder = input.phases.find((p) =>
    p.packages.includes("Deployment"),
  )?.order;
  if (
    testingOrder !== undefined &&
    deployOrder !== undefined &&
    deployOrder < testingOrder
  ) {
    push(
      "impossible_order",
      "error",
      "Deployment phase ordered before Testing",
      ["Deployment", "Testing"],
    );
  }

  for (const node of input.nodes) {
    for (const dep of node.dependsOn) {
      if (!BUILD_PACKAGES.includes(dep)) {
        push(
          "missing_dependency",
          "error",
          `${node.id} depends on unknown package ${dep}`,
          [dep],
        );
      }
    }
  }

  return issues;
}

function computeReadiness(
  signals: BuildPlannerSignals,
  validation: BuildValidationIssue[],
): number {
  const errors = validation.filter((v) => v.severity === "error").length;
  const warnings = validation.filter((v) => v.severity === "warning").length;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        signals.ctoReadiness * 0.45 +
          signals.ctoConfidence * 0.25 +
          (100 - signals.ctoRisk) * 0.15 +
          15 -
          errors * 18 -
          warnings * 4,
      ),
    ),
  );
}
