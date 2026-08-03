import type {
  SandboxInputs,
  SuiteResult,
  TrustStore,
  WorkerQualityScore,
} from "../types";

export function emptyTrustStore(): TrustStore {
  return {
    version: 0,
    scores: [],
    routingPreferences: [],
    updatedAt: new Date().toISOString(),
  };
}

/** Persistable worker quality metrics + trust evolution. */
export function computeWorkerScores(input: {
  inputs: SandboxInputs;
  suites: SuiteResult[];
  previous: TrustStore;
}): { scores: WorkerQualityScore[]; nextTrust: TrustStore } {
  const failed = input.suites.flatMap((s) =>
    s.checks.filter((c) => c.result === "FAIL"),
  );
  const passedSuites = input.suites.filter((s) => s.result === "PASS").length;
  const totalSuites = input.suites.length;
  const archPass =
    input.suites.find((s) => s.id === "architecture")?.result === "PASS";
  const reviewPass =
    input.suites.find((s) => s.id === "ai-decision")?.result === "PASS";
  const blockers = input.inputs.claudePackage?.productionReadiness.blockers.length ?? 0;
  const recoveries =
    input.inputs.executionOs?.snapshot.recovery.checkpoints.length ?? 0;
  const failures = input.inputs.orchestrator?.failures.length ?? 0;

  const base = (id: string, name: string, bias: Partial<WorkerQualityScore>): WorkerQualityScore => {
    const prev = input.previous.scores.find((s) => s.workerId === id);
    const sample = (prev?.sampleSize ?? 0) + 1;
    const observed =
      failed.length === 0 ? 100 : Math.max(0, 100 - failed.length * 12);
    // No prior samples → start from this run only (do not seed 70%)
    const successRate = Math.round(
      prev
        ? (prev.successRate * (sample - 1) + observed) / sample
        : observed,
    );
    const trustScore = clamp(
      Math.round(
        successRate * 0.35 +
          (bias.architectureAccuracy ?? (archPass ? 90 : 55)) * 0.2 +
          (bias.reviewAccuracy ?? (reviewPass ? 88 : 60)) * 0.15 +
          (100 - (bias.bugDensity ?? blockers * 10)) * 0.1 +
          (bias.recoveryRate ?? (recoveries > 0 ? 80 : 70)) * 0.1 +
          (100 - (bias.reworkCount ?? failures) * 5) * 0.1,
      ),
    );
    return {
      workerId: id,
      name,
      successRate,
      recoveryRate: bias.recoveryRate ?? (recoveries > 0 ? 85 : 0),
      averageTimeMinutes: bias.averageTimeMinutes ?? 0,
      bugDensity: bias.bugDensity ?? blockers,
      reworkCount: (prev?.reworkCount ?? 0) + (failed.length > 0 ? 1 : 0),
      architectureAccuracy: bias.architectureAccuracy ?? (archPass ? 92 : 60),
      reviewAccuracy: bias.reviewAccuracy ?? (reviewPass ? 90 : 65),
      trustScore,
      sampleSize: sample,
    };
  };

  const repoFail = failed.some((f) => /repository/i.test(f.detail + f.name));
  const scores: WorkerQualityScore[] = [
    base("cursor", "Cursor", {
      architectureAccuracy: archPass ? 90 : 50,
      bugDensity: blockers + (repoFail ? 3 : 0),
      averageTimeMinutes: 18,
      recoveryRate: recoveries > 0 ? 88 : 65,
    }),
    base("claude", "Claude", {
      reviewAccuracy: reviewPass ? 94 : 70,
      architectureAccuracy: 85,
      averageTimeMinutes: 8,
      bugDensity: Math.max(0, blockers - 1),
    }),
    base("qa", "QA", {
      reviewAccuracy: 80,
      averageTimeMinutes: 6,
      bugDensity: blockers,
    }),
    base("github", "GitHub", {
      successRate: passedSuites === totalSuites ? 95 : 60,
      averageTimeMinutes: 4,
      architectureAccuracy: 75,
      reviewAccuracy: 70,
    }),
    base("security", "Security Worker", {
      reviewAccuracy: 92,
      averageTimeMinutes: 7,
    }),
  ];

  // Evolution: Cursor fails repositories → reduce trust; Claude catches → trust grows
  if (repoFail) {
    const cursor = scores.find((s) => s.workerId === "cursor");
    if (cursor) cursor.trustScore = clamp(cursor.trustScore - 15);
  }
  if (input.inputs.claudePackage && blockers === 0) {
    const claude = scores.find((s) => s.workerId === "claude");
    if (claude) claude.trustScore = clamp(claude.trustScore + 5);
  }

  const routingPreferences = [
    {
      id: "route-impl",
      rule: "Prefer highest-trust implementation worker for Cursor tasks",
      preferredWorker: pickBest(scores, ["cursor"]),
      trustFloor: 50,
    },
    {
      id: "route-review",
      rule: "Prefer highest-trust reviewer; run Security first if Claude trust high on security",
      preferredWorker: pickBest(scores, ["claude", "security"]),
      trustFloor: 55,
    },
  ];

  const nextTrust: TrustStore = {
    version: input.previous.version + 1,
    scores,
    routingPreferences,
    updatedAt: new Date().toISOString(),
  };

  return { scores, nextTrust };
}

function pickBest(scores: WorkerQualityScore[], ids: string[]): string {
  const subset = scores.filter((s) => ids.includes(s.workerId));
  subset.sort((a, b) => b.trustScore - a.trustScore);
  return subset[0]?.workerId ?? ids[0]!;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}
