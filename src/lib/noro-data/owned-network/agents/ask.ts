import type { NoroProductId } from "../../types";
import { getOwnedCorpus } from "../corpus";
import { recordDemand, topDemandCategories } from "../demand";
import { runAgent } from "./orchestrator";
import { applyRefinement, parseIntent, type QueryPlan } from "./intent";
import { countPlanCandidates, executePlan, verifyHits, type AskHit } from "./retrieve";
import { nowIso } from "../util";
import { buildResearch, researchIntent, researchIcp, researchPlan, observedIntelligence } from "./brain";
import { previewLeadDiscovery, storedLeadPeople } from "../../leads/discover";
import { watchedEntityIds } from "../../continuous";
import { runFundedEnrichment } from "../../enrichment";

/** Explicit authorized action only; natural-language Ask never silently buys enrichment. */
export function requestBrainEnrichment(opts: Parameters<typeof runFundedEnrichment>[0]) {
  return runFundedEnrichment(opts);
}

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

export function getAskSession(id: string, accountId?: string): AskSession | null {
  const session = sessions().get(accountId ? JSON.stringify([accountId, id]) : id);
  return session ? structuredClone(session) : null;
}

export async function askNoro(opts: {
  sessionId: string;
  accountId?: string;
  text: string;
  product?: NoroProductId;
  refine?: boolean;
  maxResults?: number;
  requestId?: string;
}) {
  recordDemand(opts.text);
  const sessionKey = opts.accountId ? JSON.stringify([opts.accountId, opts.sessionId]) : opts.sessionId;
  const existing = sessions().get(sessionKey);
  const plan =
    opts.refine && existing?.plan ? applyRefinement(existing.plan, opts.text) : parseIntent(opts.text);
  if (opts.product) plan.product = opts.product;

  plan.limit = Math.min(plan.limit, Math.max(0, opts.maxResults ?? plan.limit));
  if (/\bctos\b/i.test(opts.text)) plan.filters.peopleRole = "CTO";
  const intent = researchIntent(opts.text, plan);
  // Broad intelligence questions retrieve candidates, then require observed history.
  if (intent.kind === "company_intelligence" && !plan.filters.targetCompany && !plan.filters.country && !plan.filters.industry) plan.q = "";
  const requestsChanges = /\b(changed?|changes)\b/i.test(opts.text);
  const requestsGrowth = /\b(growing|growth|momentum)\b/i.test(opts.text);
  const requestsSignals = /\bsignals?\b/i.test(opts.text);
  const requestsWatched = /\bwatched\b/i.test(opts.text);
  const named = opts.text.match(/changed (?:about|at)\s+(.+?)[?.]*$/i) ?? opts.text.match(/why is\s+(.+?)\s+showing/i);
  if (named?.[1] && !/^this company$/i.test(named[1])) plan.filters.targetCompany = named[1].replace(/[?.]+$/, "").trim();
  if (intent.kind === "company_intelligence") {
    delete plan.filters.recentlyChanged; // A recent refresh is not an observed change.
    delete plan.filters.momentum; // Existing quality score is not business momentum.
    plan.ranking = ["confidence", "sourceCount", "freshness"];
  }
  const executions: Array<{ stage: string; status: string; errors: string[] }> = [];
  const errors: string[] = [];
  async function step<T>(stage: string, agentType: "intent" | "query_planner" | "result_verifier" | "ask", fn: () => T) {
    const response = await runAgent({ agentType, objective: stage, source: "noro-store", fn });
    executions.push({ stage, status: response.run.status, errors: response.run.errors });
    errors.push(...response.run.errors);
    return response.result;
  }
  const understood = await step("INTENT", "intent", () => intent);
  const planned = understood?.understood ? await step("PLAN", "query_planner", () => researchPlan(intent)) : null;
  const companies = planned ? getOwnedCorpus().listCompanies() : [];
  const candidates = planned ? countPlanCandidates(companies, plan) : 0;
  const retrieved = planned ? await step("RETRIEVAL", "query_planner", () => {
    if (plan.filters.hiring || plan.filters.similarTo) return [];
    let hits = intent.kind === "lead_research" ? previewLeadDiscovery(researchIcp(plan), companies).hits : executePlan(companies, plan);
    if (requestsWatched) {
      const watched = opts.accountId ? watchedEntityIds(opts.accountId) : new Set<string>();
      hits = hits.filter(h => watched.has(h.id));
    }
    if (requestsChanges || requestsGrowth || requestsSignals) hits = hits.filter(h => {
      const observations = observedIntelligence(h.id);
      return (!requestsChanges || observations.normalizedChanges.length > 0) && (!requestsSignals || observations.verifiedSignals.length > 0)
        && (!requestsGrowth || observations.verifiedSignals.some(s => s.kind === "observed_metric_change" && s.currentValue > s.previousValue));
    });
    return hits.slice(0, plan.limit);
  }) : null;
  const rawHits = retrieved ?? [];
  const checked = retrieved ? await step("VERIFICATION", "result_verifier", () => verifyHits(companies, plan, rawHits)) : null;
  const peopleByCompany = checked && intent.kind === "lead_research" ? await step("PEOPLE", "query_planner", () => new Map(checked.map(h => [h.id, storedLeadPeople(companies.find(c => c.id === h.id)!, plan.filters.peopleRole, true)]))) : undefined;
  const intelligenceByCompany = checked && intent.kind === "company_intelligence" ? await step("INTELLIGENCE", "query_planner", () => new Map(checked.map(h => [h.id, observedIntelligence(h.id)]))) : undefined;
  const synthesized = checked && peopleByCompany !== null && intelligenceByCompany !== null ? await step("SYNTHESIS", "ask", () => checked) : null;
  const verified = synthesized ?? [];
  let outreachByCompany: Map<string, Awaited<ReturnType<typeof import("../../outreach/intelligence").outreachCompanyIntelligence>>> | undefined;
  if(opts.accountId && /outreach|campaign|emails?|repl(?:y|ies)|bounce/i.test(opts.text)) {
    const {outreachCompanyIntelligence}=await import("../../outreach/intelligence");
    try {outreachByCompany=new Map(await Promise.all(verified.map(async hit=>[hit.id,await outreachCompanyIntelligence(opts.accountId!,hit.id)] as const)));}catch{errors.push("outreach_evidence_unavailable");}
  }
  const brain = buildResearch({ text: opts.text, intent, plan, companies, hits: verified, executions, errors, peopleByCompany: peopleByCompany ?? undefined, intelligenceByCompany: intelligenceByCompany ?? undefined, outreachByCompany });

  const session: AskSession = {
    id: opts.sessionId,
    product: plan.product,
    plan,
    hits: verified,
    turns: [
      ...(existing?.turns.slice(-18) ?? []),
      { role: "user", text: opts.text, at: nowIso() },
      {
        role: "agent",
        text: brain.synthesis,
        at: nowIso(),
      },
    ],
  };
  sessions().set(sessionKey, structuredClone(session));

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
    brain: { ...brain, requestId: opts.requestId ?? null },
    interpreted: plan,
    filters: plan.filters,
    results: verified,
    rejected: rawHits.length - verified.length,
    storeFirst: true as const,
    inventedRows: false as const,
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
