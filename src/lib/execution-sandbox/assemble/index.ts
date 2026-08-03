import { verifyBuild } from "../build";
import { verifyCoverage } from "../coverage";
import { verifyArchitecture } from "../architecture";
import { verifyAiDecisions } from "../ai-decision";
import { verifyPackages } from "../packages";
import { verifySecurity } from "../security";
import { verifyPerformance } from "../performance";
import { verifyAiDiff } from "../ai-diff";
import { buildSandboxFeedback } from "../feedback";
import { computeWorkerScores } from "../trust";
import { buildReplay, buildSandboxTimeline } from "../replay";
import type {
  CheckResult,
  SandboxInputs,
  SandboxSnapshot,
  SuiteResult,
  TrustStore,
} from "../types";

export function assembleSandbox(input: SandboxInputs): {
  snapshot: SandboxSnapshot;
  nextTrust: TrustStore;
} {
  const build = verifyBuild(input);
  const architecture = verifyArchitecture(input);
  const coverage = verifyCoverage(input);
  const packages = verifyPackages(input);
  const security = verifySecurity(input);
  const performance = verifyPerformance(input);
  const aiDecision = verifyAiDecisions(input);
  const { suite: aiDiff, findings } = verifyAiDiff(input);

  const suites: SuiteResult[] = [
    build,
    architecture,
    coverage,
    packages,
    security,
    performance,
    aiDecision,
    aiDiff,
  ];

  const blockingFailures = suites
    .flatMap((s) => s.checks)
    .filter((c) => c.result === "FAIL")
    .map((c) => `${c.category}: ${c.name}`);

  const hasFail = blockingFailures.length > 0;
  const hasWarn = suites.some((s) => s.result === "WARN");
  const overall: CheckResult = hasFail ? "FAIL" : hasWarn ? "WARN" : "PASS";
  // Only full PASS unlocks GitHub / sprint approval
  const gatePass = overall === "PASS";

  const feedback = buildSandboxFeedback({ suites, inputs: input });
  const { scores, nextTrust } = computeWorkerScores({
    inputs: input,
    suites,
    previous: input.trustStore,
  });

  const supervisorRouting = nextTrust.routingPreferences.map((r) => {
    const score = scores.find((s) => s.workerId === r.preferredWorker);
    return {
      id: r.id,
      decision: r.rule,
      basedOnTrust: score?.trustScore ?? 0,
      workerId: r.preferredWorker,
    };
  });

  const replay = buildReplay({ inputs: input, suites });
  const timeline = buildSandboxTimeline({
    suites,
    githubUnlocked: gatePass,
  });

  const auditTrail = suites.flatMap((s) =>
    s.checks.map((c) => ({
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      checkId: c.id,
      result: c.result,
      detail: `${s.name} · ${c.name}: ${c.detail}`,
    })),
  );

  const evolution = [
    ...findings.slice(0, 5).map((f) => ({
      id: f.id,
      title: f.unrelated ? "Unrelated AI diff rejected" : "Diff note",
      detail: `${f.pathOrModule}: ${f.detail}`,
    })),
    ...scores
      .filter((s) => s.workerId === "cursor" || s.workerId === "claude")
      .map((s) => ({
        id: `evo-${s.workerId}`,
        title: `${s.name} trust ${s.trustScore}`,
        detail: `success ${s.successRate}% · rework ${s.reworkCount} · arch ${s.architectureAccuracy}%`,
      })),
  ];

  if (
    input.knowledgeGraph?.snapshot.experienceHints.some((h) =>
      /repository/i.test(h.pastFailure),
    )
  ) {
    evolution.push({
      id: "evo-kg-repo",
      title: "Knowledge Graph: Cursor repository failures",
      detail:
        "Trust reduced when repository checks fail; Claude catch raises review trust",
    });
  }

  const sprint = input.cursorPackage?.sprints.find(
    (s) => s.id === input.cursorPackage?.recovery.currentSprintId,
  );

  const snapshot: SandboxSnapshot = {
    sprintId: input.cursorPackage?.recovery.currentSprintId ?? null,
    sprintName: sprint?.name ?? null,
    isolated: true,
    gate: {
      overall: gatePass ? "PASS" : "FAIL",
      githubUnlocked: gatePass,
      sprintApprovable: gatePass,
      blockingFailures:
        hasFail
          ? blockingFailures
          : hasWarn
            ? ["Sandbox WARN treated as non-PASS — GitHub remains locked"]
            : [],
      reason: gatePass
        ? "Sandbox PASS — GitHub unlocked"
        : `Sandbox blocked: ${blockingFailures.slice(0, 3).join("; ") || overall}`,
    },
    suites: {
      build,
      architecture,
      coverage,
      packages,
      security,
      performance,
      aiDecision,
      aiDiff,
    },
    feedback,
    workerScores: scores,
    trust: nextTrust,
    supervisorRouting,
    replay,
    timeline,
    auditTrail,
    evolution,
    moduleFingerprint: input.projectSpecification.specification.modules.map(
      (m) => ({
        id: m.id,
        name: m.name,
        purpose: m.purpose,
        dependencies: [...m.dependencies],
      }),
    ),
  };

  return { snapshot, nextTrust };
}
