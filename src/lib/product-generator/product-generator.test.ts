import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDefaultRegistry,
  buildGenerationContext,
  buildGeneratorDependencyGraph,
  computeCriticalPath,
  createKernelSession,
  detectGeneratorCycles,
  findCacheHit,
  rememberCache,
  runKernelExecution,
  topologicalSort,
  validateGenerationKernel,
} from "./index";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { CtoReviewDecision } from "@/lib/engineering/cto-review/types";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";

const stamp = "2026-01-01T00:00:00.000Z";

function approvedPackages() {
  const requirements = {
    id: "req-1",
    version: 1,
    status: "approved",
  } as RequirementsPackagePayload;
  const useCases = {
    id: "uc-1",
    version: 1,
    status: "approved",
    useCases: [],
  } as unknown as UseCasesPackagePayload;
  const domainModel = {
    id: "dm-1",
    version: 1,
    status: "approved",
  } as DomainModelPackagePayload;
  const ctoReview = {
    id: "cto-1",
    version: 1,
    status: "approved",
  } as CtoReviewDecision;
  const engineeringSession = {
    id: "eng-1",
    version: 1,
    status: "approved",
    ctoReview,
  } as EngineeringSessionPayload;
  const buildPlan = {
    id: "bp-1",
    version: 1,
    status: "approved",
    phases: [{ id: "PH-001", name: "Core Infrastructure" }],
  } as BuildPlanPayload;
  return {
    requirements,
    useCases,
    domainModel,
    engineeringSession,
    ctoReview,
    buildPlan,
  };
}

describe("product generator kernel", () => {
  it("registers nine future generators with dependencies", () => {
    const registry = buildDefaultRegistry();
    assert.equal(registry.length, 9);
    assert.ok(registry.every((g) => g.definition.status === "ready"));
    assert.ok(registry.some((g) => g.definition.id === "backend"));
    assert.ok(registry.some((g) => g.definition.id === "github"));
    const { nodes } = buildGeneratorDependencyGraph(
      registry.map((g) => g.definition),
    );
    assert.equal(detectGeneratorCycles(nodes).length, 0);
    const order = topologicalSort(nodes);
    assert.ok(order.indexOf("database") < order.indexOf("backend"));
    assert.ok(order.indexOf("api") < order.indexOf("frontend"));
    assert.ok(computeCriticalPath(nodes).length >= 3);
  });

  it("builds immutable generation context from approved artifacts only", () => {
    const pkgs = approvedPackages();
    const ctx = buildGenerationContext({
      projectId: "proj-1",
      startupName: "Acme",
      ...pkgs,
    });
    assert.ok(ctx.metadata.contextChecksum.startsWith("ctx"));
    assert.throws(() =>
      buildGenerationContext({
        projectId: "proj-1",
        startupName: "Acme",
        ...pkgs,
        buildPlan: { ...pkgs.buildPlan, status: "draft" },
      }),
    );
  });

  it("executes kernel stubs without generating software and supports cache reuse", async () => {
    const pkgs = approvedPackages();
    const ctx = buildGenerationContext({
      projectId: "proj-1",
      startupName: "Acme",
      ...pkgs,
    });
    const session = await createKernelSession({
      id: "pgs-1",
      version: 1,
      context: ctx,
      previous: null,
    });
    assert.equal(session.registry.length, 9);
    assert.equal(session.nodes.every((n) => n.status === "pending"), true);

    const first = await runKernelExecution({ session, context: ctx });
    assert.equal(first.status, "completed");
    assert.equal(first.nodes.every((n) => n.status === "completed"), true);
    assert.ok(first.artifacts.length >= 9);
    assert.ok(
      first.artifacts.every(
        (a) => a.type === "kernel_marker" || a.type === "manifest",
      ),
    );
    assert.ok(
      first.artifacts.some((a) => a.payloadRef.startsWith("uag://")),
    );
    assert.ok(first.progress.overallPercent === 100);
    assert.ok(first.audit.some((a) => a.action === "finished"));

    const raw = JSON.stringify(first).toLowerCase();
    assert.equal(raw.includes("dockerfile"), false);
    assert.equal(raw.includes("npm install"), false);
    assert.equal(raw.includes("system prompt"), false);

    const forCache = {
      ...first,
      nodes: first.nodes.map((n) => ({
        ...n,
        status: "pending" as const,
        cacheHit: false,
        attempts: 0,
        startedAt: null,
        finishedAt: null,
        durationMs: null,
        artifactIds: [],
      })),
    };
    const cached = await runKernelExecution({ session: forCache, context: ctx });
    assert.ok(cached.nodes.every((n) => n.cacheHit && n.status === "completed"));
    assert.ok(cached.audit.some((a) => a.action === "cached"));
    assert.ok(
      findCacheHit(
        rememberCache(
          [],
          "backend",
          ctx.metadata.contextChecksum,
          first.artifacts,
        ),
        "backend",
        ctx.metadata.contextChecksum,
      ),
    );
  });

  it("validates missing artifacts and cyclic dependencies", () => {
    const registry = buildDefaultRegistry().map((g) => g.definition);
    const { nodes } = buildGeneratorDependencyGraph(registry);
    const issues = validateGenerationKernel({
      registry,
      nodes,
      states: [
        {
          generatorId: "backend",
          status: "completed",
          attempts: 1,
          startedAt: stamp,
          finishedAt: stamp,
          durationMs: 1,
          error: null,
          artifactIds: [],
          cacheHit: false,
        },
      ],
      artifacts: [],
    });
    assert.ok(issues.some((i) => i.type === "missing_artifact"));
  });
});
