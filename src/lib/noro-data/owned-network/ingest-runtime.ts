import type { OwnedReport } from "./types";

export type OwnedIngestSnapshot = {
  status: "idle" | "running" | "completed" | "failed";
  production: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  flushedCompanies: number;
  sampleIds: string[];
  canonicalCompanies: number;
  privateCompanies: number;
  report: OwnedReport | null;
};

const g = globalThis as unknown as { __noroOwnedIngest?: OwnedIngestSnapshot };

function emptyState(): OwnedIngestSnapshot {
  return {
    status: "idle",
    production: false,
    startedAt: null,
    finishedAt: null,
    error: null,
    flushedCompanies: 0,
    sampleIds: [],
    canonicalCompanies: 0,
    privateCompanies: 0,
    report: null,
  };
}

function state(): OwnedIngestSnapshot {
  if (!g.__noroOwnedIngest) g.__noroOwnedIngest = emptyState();
  return g.__noroOwnedIngest;
}

export function ingestSnapshot(): OwnedIngestSnapshot {
  return { ...state() };
}

export function resetOwnedIngest(): void {
  g.__noroOwnedIngest = emptyState();
}

export function startOwnedIngest(opts?: {
  production?: boolean;
  secLimit?: number;
  openAlexPages?: number;
  openAlexPerPage?: number;
  domainEnrichment?: number;
  webMetadata?: number;
  secWebsiteLimit?: number;
  privateCompanies?: number;
}): { started: boolean; snapshot: OwnedIngestSnapshot } {
  const current = state();
  if (current.status === "running") {
    return { started: false, snapshot: ingestSnapshot() };
  }
  const production = opts?.production === true;
  Object.assign(current, {
    status: "running",
    production,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    flushedCompanies: 0,
    sampleIds: [],
    canonicalCompanies: 0,
    privateCompanies: 0,
    report: null,
  });
  if (process.env.NODE_TEST_CONTEXT && process.env.NORO_OWNED_INGEST_LIVE !== "1") {
    return { started: true, snapshot: ingestSnapshot() };
  }
  void runOwnedIngest({
    production,
    secLimit: Math.min(production ? 12_000 : 1_000, opts?.secLimit ?? (production ? 12_000 : 120)),
    openAlexPages: Math.min(production ? 12 : 3, opts?.openAlexPages ?? (production ? 12 : 1)),
    openAlexPerPage: Math.min(200, opts?.openAlexPerPage ?? (production ? 200 : 50)),
    domainEnrichment: Math.min(production ? 80 : 12, opts?.domainEnrichment ?? (production ? 40 : 6)),
    webMetadata: Math.min(production ? 40 : 8, opts?.webMetadata ?? (production ? 12 : 4)),
    secWebsiteLimit: Math.min(production ? 200 : 12, opts?.secWebsiteLimit ?? (production ? 120 : 6)),
    privateCompanies: Math.min(production ? 40 : 20, opts?.privateCompanies ?? (production ? 20 : 8)),
  });
  return { started: true, snapshot: ingestSnapshot() };
}

async function runOwnedIngest(opts: {
  production: boolean;
  secLimit: number;
  openAlexPages: number;
  openAlexPerPage: number;
  domainEnrichment: number;
  webMetadata: number;
  secWebsiteLimit: number;
  privateCompanies: number;
}): Promise<void> {
  const current = state();
  try {
    const { runDataFactory } = await import("./agents/factory");
    const result = await runDataFactory({
      reset: false,
      secLimit: opts.secLimit,
      openAlexPages: opts.openAlexPages,
      openAlexPerPage: opts.openAlexPerPage,
      domainEnrichment: opts.domainEnrichment,
      webMetadata: opts.webMetadata,
      secWebsiteLimit: opts.secWebsiteLimit,
      privateCompanies: opts.privateCompanies,
    });
    let flushed = 0;
    if (!process.env.NODE_TEST_CONTEXT) {
      const { prisma } = await import("@/lib/db");
      const { flushKnowledge } = await import("../intelligence-persist");
      const { flushOwnedCorpus } = await import("./persist");
      await flushKnowledge(prisma, undefined, { strict: true });
      flushed = await flushOwnedCorpus(prisma);
    }
    current.status = "completed";
    current.finishedAt = new Date().toISOString();
    current.flushedCompanies = flushed;
    current.sampleIds = result.sampleIds;
    current.canonicalCompanies = result.report.canonicalCompanies;
    current.privateCompanies = result.report.privateCompanies;
    current.report = result.report;
    if (result.errors.length) {
      current.error = result.errors.slice(0, 8).join("; ");
    }
  } catch (error) {
    current.status = "failed";
    current.finishedAt = new Date().toISOString();
    current.error = error instanceof Error ? error.message.slice(0, 240) : "owned_ingest_failed";
  }
}
