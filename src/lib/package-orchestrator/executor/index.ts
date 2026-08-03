import { listPackages, getHandler } from "../registry";
import { buildExecutionGraph } from "../graph";
import {
  checksumProjectSpecification,
  detectSpecChanges,
} from "../change-detection";
import {
  publishArtifact,
  selectPackagesToRun,
} from "../artifact-bus";
import type {
  OrchestratorInputs,
  OrchestratorPayload,
  PackageCheckpoint,
  OrchestratorPackageId,
} from "../types";
import {
  createArtifactsViaUag,
  type ArtifactInstruction,
} from "@/lib/universal-artifact-generator";

/** Ensure built-in packages are registered (idempotent via try/catch). */
import "../packages/register";

export function orchestratePackages(input: OrchestratorInputs): {
  payload: Omit<
    OrchestratorPayload,
    | "id"
    | "version"
    | "status"
    | "history"
    | "comments"
    | "createdAt"
    | "updatedAt"
    | "approvedAt"
    | "supersedes"
    | "exports"
  >;
  uagErrors: string[];
} {
  const packages = listPackages();
  const graph = buildExecutionGraph(packages);
  const previous = input.previous ?? null;

  const changeSet = detectSpecChanges({
    previousChecksum: previous?.specChecksum ?? null,
    previousSpec: null,
    current: input.projectSpecification,
  });

  // If previous orchestrator run exists, reuse its bus for skip logic
  const priorBus = previous?.artifactBus ?? [];
  // Recompute change against previous checksum only (spec body may not be stored)
  const changeSetEffective = {
    ...changeSet,
    previousChecksum: previous?.specChecksum ?? null,
    changed:
      previous?.specChecksum &&
      previous.specChecksum === checksumProjectSpecification(input.projectSpecification)
        ? []
        : changeSet.changed,
  };

  const selection = selectPackagesToRun({
    packages,
    changeSet: changeSetEffective,
    artifactBus: priorBus,
    forceAll: !previous,
  });

  const checkpoints: PackageCheckpoint[] = [];
  const artifactBus = [...priorBus];
  const failures: OrchestratorPayload["failures"] = [];
  const retries: OrchestratorPayload["retries"] = [];
  const runLog: string[] = [];

  if (graph.cycles.length) {
    for (const cycle of graph.cycles) {
      failures.push({
        id: crypto.randomUUID(),
        packageId: (cycle[0] ?? "cursor") as OrchestratorPackageId,
        message: `Circular dependency: ${cycle.join(" → ")}`,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const toRunSet = new Set(selection.toRun);

  for (const wave of graph.waves) {
    const wavePackages = wave.packageIds.filter((id) => toRunSet.has(id));
    // Simulate parallel: run all in wave (sync handlers)
    for (const packageId of wavePackages) {
      const handler = getHandler(packageId);
      const started = Date.now();
      const startedAt = new Date().toISOString();
      const priorAttempts =
        previous?.checkpoints.filter((c) => c.packageId === packageId)
          .length ?? 0;
      const attempt = priorAttempts + 1;

      if (!handler) {
        checkpoints.push({
          packageId,
          status: "failed",
          attempt,
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          artifactIds: [],
          error: `No handler registered for ${packageId}`,
          log: [`Missing handler for ${packageId}`],
        });
        failures.push({
          id: crypto.randomUUID(),
          packageId,
          message: `No handler registered for ${packageId}`,
          createdAt: new Date().toISOString(),
        });
        continue;
      }

      // Dependencies must have verified artifacts (from this run or prior)
      const def = packages.find((p) => p.id === packageId)!;
      const unmet = def.dependsOn.filter((dep) => {
        if (selection.skipped.includes(dep)) return false;
        const art = artifactBus
          .filter((a) => a.packageId === dep && a.verified)
          .sort((a, b) => b.version - a.version)[0];
        return !art;
      });

      if (unmet.length || graph.cycles.length) {
        checkpoints.push({
          packageId,
          status: "waiting",
          attempt,
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          artifactIds: [],
          error: unmet.length
            ? `Waiting on dependencies: ${unmet.join(", ")}`
            : "Blocked by circular dependency",
          log: [`Blocked: ${unmet.join(", ") || "cycle"}`],
        });
        continue;
      }

      try {
        const resolved = handler({
          projectId: input.projectId,
          startupName: input.startupName,
          projectSpecification: input.projectSpecification,
          artifactBus,
        });

        if (!resolved.ok) {
          retries.push({
            id: crypto.randomUUID(),
            packageId,
            attempt,
            createdAt: new Date().toISOString(),
          });
          checkpoints.push({
            packageId,
            status: "failed",
            attempt,
            startedAt,
            finishedAt: new Date().toISOString(),
            durationMs: Date.now() - started,
            artifactIds: [],
            error: resolved.error ?? "Package failed verification",
            log: resolved.log,
          });
          failures.push({
            id: crypto.randomUUID(),
            packageId,
            message: resolved.error ?? "Package failed",
            createdAt: new Date().toISOString(),
          });
          // Do not continue dependents — leave them waiting
          continue;
        }

        const version =
          (artifactBus.filter((a) => a.packageId === packageId).length || 0) + 1;
        const entry = publishArtifact({
          packageId,
          kind: resolved.kind,
          version,
          checksum: resolved.checksum,
          paths: resolved.paths,
          verified: true,
        });
        artifactBus.push(entry);
        checkpoints.push({
          packageId,
          status: "completed",
          attempt,
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          artifactIds: [entry.id],
          error: null,
          log: resolved.log,
        });
        runLog.push(`${packageId} completed → ${resolved.kind}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        checkpoints.push({
          packageId,
          status: "failed",
          attempt,
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
          artifactIds: [],
          error: message,
          log: [message],
        });
        failures.push({
          id: crypto.randomUUID(),
          packageId,
          message,
          createdAt: new Date().toISOString(),
        });
      }
    }

    // Mark skipped in this wave
    for (const packageId of wave.packageIds) {
      if (selection.skipped.includes(packageId)) {
        checkpoints.push({
          packageId,
          status: "skipped",
          attempt: 0,
          startedAt: null,
          finishedAt: new Date().toISOString(),
          durationMs: 0,
          artifactIds:
            artifactBus
              .filter((a) => a.packageId === packageId)
              .slice(-1)
              .map((a) => a.id) ?? [],
          error: null,
          log: ["Skipped — verified artifact still valid for unchanged spec slice"],
        });
      }
    }
  }

  const completed = checkpoints.filter((c) => c.status === "completed" || c.status === "skipped");
  const progressPercent = packages.length
    ? Math.round((completed.length / packages.length) * 100)
    : 0;

  const lastSuccessful =
    [...checkpoints].reverse().find((c) => c.status === "completed")
      ?.packageId ?? null;
  const resumeFrom =
    checkpoints.find((c) => c.status === "failed" || c.status === "waiting")
      ?.packageId ?? null;

  const viaUag = buildOrchestratorArtifacts({
    projectId: input.projectId,
    startupName: input.startupName,
    graph,
    checkpoints,
    artifactBus,
    changeSet: changeSetEffective,
    packagesToRun: selection.toRun,
    packagesSkipped: selection.skipped,
    progressPercent,
  });

  return {
    payload: {
      projectId: input.projectId,
      startupName: input.startupName,
      projectSpecificationId: input.projectSpecification.id,
      projectSpecificationVersion: input.projectSpecification.version,
      specChecksum: changeSetEffective.currentChecksum,
      graph,
      checkpoints,
      artifactBus,
      changeSet: changeSetEffective,
      packagesToRun: selection.toRun,
      packagesSkipped: selection.skipped,
      recoveryPoint: {
        lastSuccessfulPackageId: lastSuccessful,
        resumeFrom,
      },
      failures,
      retries,
      progressPercent,
      artifacts: viaUag.artifacts,
    },
    uagErrors: viaUag.errors,
  };
}

function buildOrchestratorArtifacts(input: {
  projectId: string;
  startupName: string;
  graph: ReturnType<typeof buildExecutionGraph>;
  checkpoints: PackageCheckpoint[];
  artifactBus: ReturnType<typeof publishArtifact>[];
  changeSet: OrchestratorPayload["changeSet"];
  packagesToRun: OrchestratorPackageId[];
  packagesSkipped: OrchestratorPackageId[];
  progressPercent: number;
}) {
  const pipelineMd = [
    `# Package Orchestrator — ${input.startupName}`,
    "",
    "Execution brain for AI packages. Consumes Approved Project Specification only.",
    "",
    `Progress: **${input.progressPercent}%**`,
    "",
    "## Pipeline",
    "",
    ...input.graph.waves.flatMap((w) => [
      `### ${w.id}`,
      ...w.packageIds.map((id) => {
        const cp = input.checkpoints.find((c) => c.packageId === id);
        return `- ${id}: ${cp?.status ?? "pending"}`;
      }),
      "",
    ]),
    "## Change Detection",
    "",
    `Checksum: \`${input.changeSet.currentChecksum}\``,
    `Changed: ${input.changeSet.changed.join(", ") || "none"}`,
    `To run: ${input.packagesToRun.join(", ") || "none"}`,
    `Skipped: ${input.packagesSkipped.join(", ") || "none"}`,
  ].join("\n");

  const graphMd = [
    "# Dependency Graph",
    "",
    "```mermaid",
    "flowchart TB",
    '  Spec["Project Specification"]',
    ...input.graph.nodes.map((n) => `  ${safe(n)}["${n}"]`),
    ...input.graph.nodes.map((n) => `  Spec --> ${safe(n)}`),
    ...input.graph.edges.map((e) => `  ${safe(e.to)} --> ${safe(e.from)}`),
    "```",
    "",
    "## Cycles",
    input.graph.cycles.length
      ? input.graph.cycles.map((c) => `- ${c.join(" → ")}`).join("\n")
      : "- None",
  ].join("\n");

  const busMd = [
    "# Artifact Bus",
    "",
    ...input.artifactBus.map(
      (a) =>
        `- **${a.packageId}** v${a.version} [${a.kind}] verified=${a.verified} checksum=${a.checksum}`,
    ),
  ].join("\n");

  const instructions: ArtifactInstruction[] = [
    {
      name: "package-orchestrator",
      type: "folder",
      path: "package-orchestrator",
      generator: "documentation",
      phase: "PH-ORCH",
      folderMode: "merge",
    },
    md("README.md", "package-orchestrator/README.md", pipelineMd),
    md("dependency-graph.md", "package-orchestrator/dependency-graph.md", graphMd),
    md("artifact-bus.md", "package-orchestrator/artifact-bus.md", busMd),
    {
      name: "orchestrator.json",
      type: "configuration",
      path: "package-orchestrator/orchestrator.json",
      generator: "documentation",
      phase: "PH-ORCH",
      templateFormat: "json",
      templateBody: JSON.stringify(
        {
          kind: "n0ro.package_orchestrator",
          progressPercent: input.progressPercent,
          waves: input.graph.waves,
          checksum: input.changeSet.currentChecksum,
        },
        null,
        2,
      ),
    },
  ];

  return createArtifactsViaUag({
    projectId: input.projectId,
    phase: "PH-ORCH",
    generator: "documentation",
    instructions,
  });
}

function md(name: string, path: string, body: string): ArtifactInstruction {
  return {
    name,
    type: "documentation",
    path,
    generator: "documentation",
    phase: "PH-ORCH",
    templateFormat: "markdown",
    templateBody: body,
  };
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}
