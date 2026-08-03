import { upsertArtifacts } from "../artifact-registry";
import { appendAudit, finishedAudit, startedAudit } from "../audit";
import {
  findCacheHit,
  rememberCache,
  resolveCachedArtifacts,
} from "../build-cache";
import {
  buildGeneratorDependencyGraph,
  buildParallelGroups,
  computeCriticalPath,
  topologicalSort,
} from "../dependency-resolver";
import type { GenerationContext } from "../generation-context";
import {
  buildDefaultRegistry,
  type GeneratorHandler,
} from "../generator-registry";
import { computeProgress } from "../progress-engine";
import {
  abortNode,
  canRetry,
  DEFAULT_RETRY_POLICY,
  markForRetry,
  resumePending,
  rollbackNode,
  type RetryPolicy,
} from "../retry-engine";
import { validateGenerationKernel } from "../validation";
import type {
  GeneratorId,
  GeneratorNodeState,
  ProductGenerationSessionPayload,
} from "../types";

export async function createKernelSession(input: {
  id: string;
  version: number;
  context: GenerationContext;
  previous: ProductGenerationSessionPayload | null;
  registry?: GeneratorHandler[];
}): Promise<ProductGenerationSessionPayload> {
  const handlers = input.registry ?? buildDefaultRegistry();
  const registry = handlers.map((h) => h.definition);
  const { nodes, edges } = buildGeneratorDependencyGraph(registry);
  const order = topologicalSort(nodes);
  const parallelGroups = buildParallelGroups(nodes);
  const criticalPath = computeCriticalPath(nodes);
  const now = new Date().toISOString();

  const states: GeneratorNodeState[] = order.map((id) => ({
    generatorId: id,
    status: "pending",
    attempts: 0,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
    error: null,
    artifactIds: [],
    cacheHit: false,
  }));

  const session: ProductGenerationSessionPayload = {
    id: input.previous?.id ?? input.id,
    projectId: input.context.projectId,
    startupName: input.context.startupName,
    version: input.version,
    status: "draft",
    buildPlanId: input.context.buildPlan.id,
    buildPlanVersion: input.context.buildPlan.version,
    contextChecksum: input.context.metadata.contextChecksum,
    registry,
    executionGraph: { nodes, edges, parallelGroups, criticalPath },
    nodes: states,
    artifacts: input.previous?.artifacts ?? [],
    cache: input.previous?.cache ?? [],
    progress: computeProgress({ nodes: states, criticalPath }),
    validation: [],
    audit: input.previous?.audit ?? [],
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: `Kernel session v${input.version}`,
        createdAt: now,
      },
    ],
    retryPolicy: DEFAULT_RETRY_POLICY,
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };

  session.validation = validateGenerationKernel({
    registry,
    nodes,
    states: session.nodes,
    artifacts: session.artifacts,
  });
  session.audit = appendAudit(session.audit, {
    ...startedAudit({
      generatorId: null,
      inputVersion: input.context.metadata.contextChecksum,
    }),
    outputVersion: `session@${input.version}`,
  });

  return session;
}

export async function runKernelExecution(input: {
  session: ProductGenerationSessionPayload;
  context: GenerationContext;
  registry?: GeneratorHandler[];
  policy?: RetryPolicy;
}): Promise<ProductGenerationSessionPayload> {
  const handlers = input.registry ?? buildDefaultRegistry();
  const policy = input.policy ?? input.session.retryPolicy ?? DEFAULT_RETRY_POLICY;
  const order = topologicalSort(input.session.executionGraph.nodes);
  const session: ProductGenerationSessionPayload = {
    ...input.session,
    status: "running",
    updatedAt: new Date().toISOString(),
  };

  const stateMap = new Map(session.nodes.map((n) => [n.generatorId, n]));

  for (const id of order) {
    let node = stateMap.get(id)!;
    if (node.status === "completed" || node.status === "skipped") continue;

    const handler = handlers.find((h) => h.definition.id === id);
    if (!handler || handler.definition.status === "disabled") {
      node = { ...node, status: "skipped", finishedAt: new Date().toISOString() };
      stateMap.set(id, node);
      continue;
    }

    const prereqFailed = handler.definition.dependencies.some((dep) => {
      const depNode = stateMap.get(dep);
      return depNode && depNode.status === "failed";
    });
    if (prereqFailed) {
      node = {
        ...node,
        status: "skipped",
        error: "Prerequisite failed",
        finishedAt: new Date().toISOString(),
      };
      stateMap.set(id, node);
      continue;
    }

    const cacheHit = findCacheHit(
      session.cache,
      id,
      input.context.metadata.contextChecksum,
    );
    if (cacheHit) {
      const cachedArts = resolveCachedArtifacts(session.artifacts, cacheHit);
      node = {
        ...node,
        status: "completed",
        cacheHit: true,
        artifactIds: cachedArts.map((a) => a.id),
        attempts: node.attempts + 1,
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs: 0,
      };
      stateMap.set(id, node);
      session.audit = appendAudit(session.audit, {
        action: "cached",
        generatorId: id,
        durationMs: 0,
        inputVersion: input.context.metadata.contextChecksum,
        outputVersion: cacheHit.checksum,
        errors: [],
        warnings: ["cache hit — reused artifacts"],
        actor: "product-generator",
      });
      continue;
    }

    node = {
      ...node,
      status: "running",
      attempts: node.attempts + 1,
      startedAt: new Date().toISOString(),
      error: null,
    };
    stateMap.set(id, node);
    session.nodes = [...stateMap.values()];
    session.audit = appendAudit(
      session.audit,
      startedAudit({
        generatorId: id,
        inputVersion: input.context.metadata.contextChecksum,
      }),
    );

    const validationIssues = handler.validate({
      projectId: input.context.projectId,
      contextChecksum: input.context.metadata.contextChecksum,
      currentPhase: input.context.currentPhase,
    });

    try {
      const result = await handler.execute({
        projectId: input.context.projectId,
        contextChecksum: input.context.metadata.contextChecksum,
        currentPhase: input.context.currentPhase,
      });
      session.artifacts = upsertArtifacts(session.artifacts, result.artifacts);
      session.cache = rememberCache(
        session.cache,
        id,
        input.context.metadata.contextChecksum,
        result.artifacts,
      );
      node = {
        ...node,
        status: result.status === "completed" ? "completed" : "failed",
        artifactIds: result.artifacts.map((a) => a.id),
        durationMs: result.durationMs,
        finishedAt: new Date().toISOString(),
        error: result.errors[0] ?? null,
        cacheHit: false,
      };
      if (validationIssues.length) {
        result.warnings.push(...validationIssues);
      }
      stateMap.set(id, node);
      session.audit = appendAudit(
        session.audit,
        finishedAudit({
          generatorId: id,
          inputVersion: input.context.metadata.contextChecksum,
          outputVersion: result.artifacts[0]?.checksum ?? "",
          durationMs: result.durationMs,
          errors: result.errors,
          warnings: result.warnings,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Generator failed";
      node = {
        ...node,
        status: "failed",
        error: message,
        finishedAt: new Date().toISOString(),
      };
      stateMap.set(id, node);
      session.audit = appendAudit(
        session.audit,
        finishedAudit({
          generatorId: id,
          inputVersion: input.context.metadata.contextChecksum,
          outputVersion: "",
          durationMs: 0,
          errors: [message],
        }),
      );
      if (canRetry(node, policy)) {
        stateMap.set(id, markForRetry(node));
      }
    }
  }

  session.nodes = order.map((id) => stateMap.get(id)!);
  session.progress = computeProgress({
    nodes: session.nodes,
    criticalPath: session.executionGraph.criticalPath,
  });
  session.validation = validateGenerationKernel({
    registry: session.registry,
    nodes: session.executionGraph.nodes,
    states: session.nodes,
    artifacts: session.artifacts,
  });
  const anyFailed = session.nodes.some((n) => n.status === "failed");
  session.status = anyFailed ? "failed" : "completed";
  session.updatedAt = new Date().toISOString();
  session.history = [
    ...session.history,
    {
      id: crypto.randomUUID(),
      action: session.status,
      note: `Kernel execution ${session.status}`,
      createdAt: session.updatedAt,
    },
  ];
  return session;
}

export function retryFailedGenerators(
  session: ProductGenerationSessionPayload,
): ProductGenerationSessionPayload {
  return {
    ...session,
    nodes: session.nodes.map((n) =>
      n.status === "failed" && canRetry(n, session.retryPolicy)
        ? markForRetry(n)
        : n,
    ),
    status: "draft",
    updatedAt: new Date().toISOString(),
  };
}

export function resumeSession(
  session: ProductGenerationSessionPayload,
): ProductGenerationSessionPayload {
  return {
    ...session,
    nodes: resumePending(session.nodes),
    status: "draft",
    updatedAt: new Date().toISOString(),
  };
}

export function abortSession(
  session: ProductGenerationSessionPayload,
): ProductGenerationSessionPayload {
  return {
    ...session,
    nodes: session.nodes.map((n) =>
      n.status === "pending" || n.status === "running" ? abortNode(n) : n,
    ),
    status: "cancelled",
    updatedAt: new Date().toISOString(),
  };
}

export function rollbackSession(
  session: ProductGenerationSessionPayload,
): ProductGenerationSessionPayload {
  return {
    ...session,
    nodes: session.nodes.map(rollbackNode),
    artifacts: [],
    cache: [],
    status: "draft",
    progress: computeProgress({
      nodes: session.nodes.map(rollbackNode),
      criticalPath: session.executionGraph.criticalPath,
    }),
    updatedAt: new Date().toISOString(),
  };
}

export function skipGenerator(
  session: ProductGenerationSessionPayload,
  generatorId: GeneratorId,
): ProductGenerationSessionPayload {
  return {
    ...session,
    nodes: session.nodes.map((n) =>
      n.generatorId === generatorId
        ? {
            ...n,
            status: "skipped",
            finishedAt: new Date().toISOString(),
          }
        : n,
    ),
    updatedAt: new Date().toISOString(),
  };
}
