import type { NoroProductId } from "../../types";
import { getOwnedCorpus } from "../corpus";
import { recordDemand, topDemandCategories } from "../demand";
import { runAgent, getOrchestrator } from "./orchestrator";
import { applyRefinement, parseIntent, type QueryPlan } from "./intent";
import { countPlanCandidates, executePlan, verifyHits, type AskHit } from "./retrieve";
import { nowIso } from "../util";

export type AskSession = {
  id: string;
  product: NoroProductId;
  plan: QueryPlan | null;
  hits: AskHit[];
  turns: Array<{ role: "user" | "agent"; text: string; at: string }>;
};

const g = globalThis as unknown as { __noroAskSessions?: Map<string, AskSession> };

function sessions() {
  if (!g.__noroAskSessions) g.__noroAskSessions = new Map();
  return g.__noroAskSessions;
}

export function getAskSession(id: string): AskSession | null {
  return sessions().get(id) ?? null;
}

export async function askNoro(opts: {
  sessionId: string;
  text: string;
  product?: NoroProductId;
  refine?: boolean;
}): Promise<{
  interpreted: QueryPlan;
  filters: QueryPlan["filters"];
  results: AskHit[];
  rejected: number;
  storeFirst: true;
  inventedRows: false;
  product: NoroProductId;
  session: AskSession;
  coverage: {
    canonicalCompanies: number;
    searched: number;
    candidates: number;
    matched: number;
    rejected: number;
  };
  pendingActions: QueryPlan["actions"];
  people?: {
    mode: "on_demand";
    premiumRequired: true;
    role: string;
    targetCompanyId: string | null;
    note: string;
    providerCalls: 0;
  };
}> {
  recordDemand(opts.text);
  const existing = sessions().get(opts.sessionId);
  const plan =
    opts.refine && existing?.plan ? applyRefinement(existing.plan, opts.text) : parseIntent(opts.text);
  if (opts.product) plan.product = opts.product;

  const intentRun = await runAgent({
    agentType: "intent",
    objective: "Parse natural language into a retrieval plan. Do not invent rows.",
    source: "noro-store",
    input: { text: opts.text, refine: Boolean(opts.refine) },
    fn: () => plan,
  });

  const plannerRun = await runAgent({
    agentType: "query_planner",
    objective: "Store-first hybrid retrieval over canonical companies",
    source: "noro-store",
    input: { plan },
    fn: () => {
      const corpus = getOwnedCorpus();
      const executed = executePlan(corpus.listCompanies(), plan);
      return { count: executed.length, ids: executed.map((h) => h.id) };
    },
  });

  const corpus = getOwnedCorpus();
  const companies = corpus.listCompanies();
  const candidates = countPlanCandidates(companies, plan);
  const rawHits = executePlan(companies, plan);
  const verified = verifyHits(companies, plan, rawHits);

  await runAgent({
    agentType: "result_verifier",
    objective: "Every result must satisfy combined constraints",
    source: "noro-store",
    input: { requested: rawHits.length },
    fn: () => ({ kept: verified.length, dropped: rawHits.length - verified.length }),
  });

  await runAgent({
    agentType: "ask",
    objective: "Explain matches from evidence, not chain-of-thought",
    source: "noro-store",
    fn: () => ({ results: verified.length, product: plan.product }),
  });

  const session: AskSession = {
    id: opts.sessionId,
    product: plan.product,
    plan,
    hits: verified,
    turns: [
      ...(existing?.turns ?? []),
      { role: "user", text: opts.text, at: nowIso() },
      {
        role: "agent",
        text: `Matched ${verified.length} stored companies. Plan ${plan.version}.`,
        at: nowIso(),
      },
    ],
  };
  sessions().set(opts.sessionId, session);
  void intentRun;
  void plannerRun;
  void getOrchestrator;

  const people =
    plan.filters.peopleRole
      ? {
          mode: "on_demand" as const,
          premiumRequired: true as const,
          role: plan.filters.peopleRole,
          targetCompanyId: verified[0]?.id ?? null,
          note: "People and contacts are on demand. Stored evidence first. Paid Apollo/Coresignal enrichment requires confirmation and prepaid balance. No guessed emails or phones.",
          providerCalls: 0 as const,
        }
      : undefined;

  return {
    interpreted: plan,
    filters: plan.filters,
    results: verified,
    rejected: rawHits.length - verified.length,
    storeFirst: true,
    inventedRows: false,
    product: plan.product,
    session,
    coverage: {
      canonicalCompanies: companies.length,
      searched: companies.length,
      candidates,
      matched: verified.length,
      rejected: rawHits.length - verified.length,
    },
    pendingActions: plan.actions,
    people,
  };
}

export function askDemand() {
  return topDemandCategories();
}
