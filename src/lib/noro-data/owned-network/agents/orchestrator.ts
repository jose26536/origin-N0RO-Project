import type { AgentRun, AgentRunStatus, AgentType } from "../types";
import { nowIso } from "../util";
import { DEFAULT_CEILINGS } from "../jobs";
import { aiStats } from "./ai";

export type OrchestratorControls = {
  paused: boolean;
  disabledAgents: Set<AgentType>;
  disabledSources: Set<string>;
  concurrency: number;
  dailyBudgetUsd: number;
  maxAiCalls: number;
  maxProviderCalls: number;
  retryLimit: number;
  perProviderBudgetUsd: Map<string, number>;
  providerSpendUsd: Map<string, number>;
};

const g = globalThis as unknown as {
  __noroOrch?: {
    runs: AgentRun[];
    policyBlocks: number;
    spendUsd: number;
    providerCalls: number;
    controls: OrchestratorControls;
  };
};

function state() {
  if (!g.__noroOrch) {
    g.__noroOrch = {
      runs: [],
      policyBlocks: 0,
      spendUsd: 0,
      providerCalls: 0,
      controls: {
        paused: false,
        disabledAgents: new Set(),
        disabledSources: new Set(),
        concurrency: DEFAULT_CEILINGS.concurrency,
        dailyBudgetUsd: DEFAULT_CEILINGS.dailyBudgetUsd,
        maxAiCalls: 40,
        maxProviderCalls: DEFAULT_CEILINGS.maxProviderCalls,
        retryLimit: DEFAULT_CEILINGS.retries,
        perProviderBudgetUsd: new Map([
          ["apollo", 0],
          ["coresignal", 0],
          ["sec-edgar", 0],
          ["openalex", 0],
        ]),
        providerSpendUsd: new Map(),
      },
    };
  }
  return g.__noroOrch;
}

export function resetOrchestrator() {
  g.__noroOrch = undefined;
  state();
}

export function getOrchestrator() {
  const s = state();
  return {
    controls: s.controls,
    runs: () => s.runs,
    policyBlocks: () => s.policyBlocks,
    spendUsd: () => s.spendUsd,
    pause() {
      s.controls.paused = true;
    },
    resume() {
      s.controls.paused = false;
    },
    cancel(jobId: string) {
      for (const run of s.runs) {
        if (run.jobId === jobId && (run.status === "RUNNING" || run.status === "QUEUED" || run.status === "WAITING")) {
          run.status = "FAILED";
          run.errors.push("cancelled");
          run.completedAt = nowIso();
        }
      }
    },
    disableAgent(type: AgentType) {
      s.controls.disabledAgents.add(type);
    },
    enableAgent(type: AgentType) {
      s.controls.disabledAgents.delete(type);
    },
    disableSource(sourceId: string) {
      s.controls.disabledSources.add(sourceId);
    },
    enableSource(sourceId: string) {
      s.controls.disabledSources.delete(sourceId);
    },
    setConcurrency(n: number) {
      s.controls.concurrency = Math.max(1, Math.min(4, n));
    },
    setDailyBudget(usd: number) {
      s.controls.dailyBudgetUsd = Math.max(0, usd);
    },
    setProviderBudget(sourceId: string, usd: number) {
      s.controls.perProviderBudgetUsd.set(sourceId, Math.max(0, usd));
    },
    snapshot() {
      const ai = aiStats();
      const byStatus: Record<string, number> = {};
      for (const run of s.runs) byStatus[run.status] = (byStatus[run.status] ?? 0) + 1;
      return {
        paused: s.controls.paused,
        concurrency: s.controls.concurrency,
        dailyBudgetUsd: s.controls.dailyBudgetUsd,
        retryLimit: s.controls.retryLimit,
        perProviderBudgetUsd: Object.fromEntries(s.controls.perProviderBudgetUsd),
        spendUsd: s.spendUsd,
        providerCalls: s.providerCalls,
        policyBlocks: s.policyBlocks,
        disabledAgents: [...s.controls.disabledAgents],
        disabledSources: [...s.controls.disabledSources],
        runs: s.runs.length,
        byStatus,
        ai,
        recent: s.runs.slice(-20),
      };
    },
  };
}

export async function runAgent<T>(opts: {
  agentType: AgentType;
  objective: string;
  source: string;
  input?: Record<string, unknown>;
  fn: () => Promise<T> | T;
}): Promise<{ run: AgentRun; result: T | null }> {
  const s = state();
  const run: AgentRun = {
    jobId: `job_${opts.agentType}_${Date.now().toString(36)}`,
    agentType: opts.agentType,
    objective: opts.objective,
    source: opts.source,
    input: opts.input ?? {},
    output: {},
    status: "QUEUED",
    confidence: 1,
    provenance: { source: opts.source },
    startedAt: nowIso(),
    completedAt: null,
    cost: 0,
    errors: [],
    retryCount: 0,
  };
  s.runs.push(run);

  if (s.controls.paused) {
    run.status = "WAITING";
    run.errors.push("orchestrator_paused");
    return { run, result: null };
  }
  if (s.controls.disabledAgents.has(opts.agentType)) {
    run.status = "BLOCKED_POLICY";
    run.errors.push(`agent_disabled:${opts.agentType}`);
    s.policyBlocks += 1;
    run.completedAt = nowIso();
    return { run, result: null };
  }
  if (s.controls.disabledSources.has(opts.source)) {
    run.status = "BLOCKED_POLICY";
    run.errors.push(`source_disabled:${opts.source}`);
    s.policyBlocks += 1;
    run.completedAt = nowIso();
    return { run, result: null };
  }
  if (s.spendUsd >= s.controls.dailyBudgetUsd) {
    run.status = "BLOCKED_POLICY";
    run.errors.push("daily_budget_ceiling");
    s.policyBlocks += 1;
    run.completedAt = nowIso();
    return { run, result: null };
  }
  if (s.providerCalls >= s.controls.maxProviderCalls) {
    run.status = "BLOCKED_POLICY";
    run.errors.push("provider_call_ceiling");
    s.policyBlocks += 1;
    run.completedAt = nowIso();
    return { run, result: null };
  }
  const providerCap = s.controls.perProviderBudgetUsd.get(opts.source);
  const spent = s.controls.providerSpendUsd.get(opts.source) ?? 0;
  if (providerCap != null && spent > providerCap) {
    run.status = "BLOCKED_POLICY";
    run.errors.push(`provider_budget_ceiling:${opts.source}`);
    s.policyBlocks += 1;
    run.completedAt = nowIso();
    return { run, result: null };
  }

  run.status = "RUNNING";
  try {
    const result = await opts.fn();
    run.status = "COMPLETED";
    run.output =
      result && typeof result === "object"
        ? (result as Record<string, unknown>)
        : { value: result as unknown };
    run.completedAt = nowIso();
    return { run, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "agent_failed";
    run.errors.push(message.slice(0, 400));
    run.completedAt = nowIso();
    if (message.startsWith("source_blocked") || message.startsWith("behavior_not_permitted") || message.startsWith("bulk_disabled")) {
      run.status = "BLOCKED_POLICY";
      s.policyBlocks += 1;
    } else {
      run.status = "FAILED";
    }
    return { run, result: null };
  }
}

export function recordProviderCall(costUsd = 0, sourceId?: string) {
  const s = state();
  s.providerCalls += 1;
  s.spendUsd += costUsd;
  if (sourceId) {
    s.controls.providerSpendUsd.set(sourceId, (s.controls.providerSpendUsd.get(sourceId) ?? 0) + costUsd);
  }
}

export function markRun(run: AgentRun, patch: Partial<AgentRun> & { status?: AgentRunStatus }) {
  Object.assign(run, patch);
  if (patch.status === "COMPLETED" || patch.status === "FAILED" || patch.status === "PARTIAL" || patch.status === "BLOCKED_POLICY") {
    run.completedAt = run.completedAt ?? nowIso();
  }
}
