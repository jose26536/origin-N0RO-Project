import type { JobState } from "./types";
import { nowIso } from "./util";

export const DEFAULT_CEILINGS = {
  maxCompanies: 25_000,
  maxProviderCalls: 15_000,
  maxCostUsd: 5,
  dailyBudgetUsd: 5,
  concurrency: 1,
  retries: 3,
};

export function createJob(sourceId: string, ceiling: number): JobState {
  const ts = nowIso();
  return {
    id: `job_${sourceId}_${ts.slice(0, 19).replace(/[-:T]/g, "")}`,
    sourceId,
    status: "queued",
    cursor: "0",
    fetched: 0,
    accepted: 0,
    rejected: 0,
    duplicates: 0,
    costUsd: 0,
    ceiling,
    error: null,
    startedAt: ts,
    updatedAt: ts,
  };
}

export function checkpoint(job: JobState, patch: Partial<JobState>): JobState {
  Object.assign(job, patch, { status: "checkpointed", updatedAt: nowIso() });
  return job;
}

export function complete(job: JobState, patch: Partial<JobState> = {}): JobState {
  Object.assign(job, patch, { status: "completed", updatedAt: nowIso() });
  return job;
}

export function fail(job: JobState, error: string): JobState {
  job.status = "failed";
  job.error = error.slice(0, 500);
  job.updatedAt = nowIso();
  return job;
}

export function assertWithinCeiling(job: JobState) {
  if (job.accepted >= job.ceiling) {
    throw new Error(`job_ceiling:${job.sourceId}:${job.ceiling}`);
  }
  if (job.costUsd > DEFAULT_CEILINGS.maxCostUsd) {
    throw new Error(`job_cost_ceiling:${job.sourceId}`);
  }
}
