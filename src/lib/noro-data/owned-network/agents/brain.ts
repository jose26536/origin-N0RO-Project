import { icpSchema } from "../../leads/icp";
import { storedLeadPeople } from "../../leads/discover";
import { getCachedVerify, verifyCacheKey } from "../../verify/cache";
import type { CanonicalCompany } from "../types";
import type { QueryPlan } from "./intent";
import type { AskHit } from "./retrieve";

export function researchIntent(text: string, plan: QueryPlan) {
  const unsupported = !text.trim() || /\b(weather|recipe|write code|tell.*joke|buy|purchase|send.*emails?|private.*data)\b/i.test(text);
  const kind = unsupported ? "unsupported" : /\b(leads?|prospects?|people|contacts?|ctos?|decision makers?|enrich)\b/i.test(text) || plan.filters.peopleRole ? "lead_research"
    : /\b(chang(?:e|ed|es)|happening|growing|growth|social|signals?|trends?|history|watchlists?|hiring)\b/i.test(text) ? "company_intelligence" : "company_research";
  return { kind, objective: kind === "unsupported" ? "Request is outside stored NORO research capabilities" : kind === "lead_research" ? "Identify and qualify companies and available company-linked people" : kind === "company_intelligence" ? "Compare observed company evidence and changes" : "Identify companies from stored evidence",
    criteria: structuredClone(plan.filters), requestedOutput: kind === "lead_research" ? "ranked_companies_and_people" : "ranked_companies", understood: !unsupported };
}

export function researchIcp(plan: QueryPlan) {
  const { hiring: _h, momentum: _m, recentlyChanged: _c, similarTo: _s, verifiedDomain: _d, ...filters } = plan.filters;
  return icpSchema.parse({ name: "Ask research ICP", filters, limit: Math.max(1, Math.min(20, plan.limit)), ranking: plan.ranking.filter(r => r !== "momentum").length ? plan.ranking.filter(r => r !== "momentum") : ["confidence"] });
}

export function researchPlan(intent: ReturnType<typeof researchIntent>) {
  return [
    { stage: "INTENT", tool: "intent", mode: "local" },
    { stage: "PLAN", tool: "query_planner", mode: "local" },
    { stage: "RETRIEVAL", tool: intent.kind === "lead_research" ? "leads.preview" : "company.search", mode: "store_only" },
    { stage: "VERIFICATION", tool: "result_verifier", mode: "constraints_and_cached_verify" },
    ...(intent.kind === "company_intelligence" ? [{ stage: "INTELLIGENCE", tool: "intelligence.history", mode: "store_only" }] : []),
    ...(intent.kind === "lead_research" ? [{ stage: "PEOPLE", tool: "leads.stored_people", mode: "store_only" }] : []),
    { stage: "SYNTHESIS", tool: "ask", mode: "evidence_template" },
  ];
}

export { continuousEntity as observedIntelligence } from "../../continuous";
import { continuousEntity as observedIntelligence } from "../../continuous";

export function buildResearch(opts: { text: string; plan: QueryPlan; companies: CanonicalCompany[]; hits: AskHit[]; executions: Array<{ stage: string; status: string; errors: string[] }>; errors: string[];
  intent?: ReturnType<typeof researchIntent>;
  peopleByCompany?: Map<string, ReturnType<typeof storedLeadPeople>>;
  intelligenceByCompany?: Map<string, ReturnType<typeof observedIntelligence>>;
  outreachByCompany?: Map<string, Awaited<ReturnType<typeof import("../../outreach/intelligence").outreachCompanyIntelligence>>>;
}) {
  const intent = opts.intent ?? researchIntent(opts.text, opts.plan);
  const findings = opts.hits.map(hit => {
    const company = opts.companies.find(c => c.id === hit.id)!;
    const cache = company.identifiers.lei ? getCachedVerify(verifyCacheKey({ lei: company.identifiers.lei })) : null;
    const verified = cache?.ok && cache.kind === "profile" && cache.profile.fields.lei.value === company.identifiers.lei ? cache.profile : null;
    return { companyId: hit.id, name: hit.name, score: hit.confidence, reasons: hit.whyMatched,
      source: hit.sources, provenance: hit.evidence, evidence: hit.evidence, sourceDates: hit.evidence.map(e => e.observedAt),
      freshness: hit.freshness, confidence: hit.confidence,
      ...(opts.outreachByCompany?.has(hit.id) ? { outreach: opts.outreachByCompany.get(hit.id) } : {}),
      // Retrieval constraint checks do not certify registry/contact/business claims.
      verification: verified ? { STATUS: "VERIFIED", scope: "cached_registry_profile", evidence: verified, freshness: verified.retrievedAt } : { STATUS: "UNVERIFIED", scope: "registry", nextAction: "/api/v1/verify" },
      missingEvidence: hit.evidence.length ? [] : ["Source evidence missing; identity is an unverified stored record."],
      ...(intent.kind === "lead_research" ? { people: opts.peopleByCompany?.get(hit.id) ?? [], enrichment: { STATUS: "BLOCKED", PROVIDER_REQUIRED: "YES", reason: "Separate confirmed Leads request required; Ask never acquires paid contacts." } } : {}),
      ...(intent.kind === "company_intelligence" ? { intelligence: opts.intelligenceByCompany?.get(hit.id) } : {}),
    };
  });
  const errors = [...opts.errors];
  if (!intent.understood) errors.push("unsupported_request");
  if (opts.plan.filters.hiring) errors.push("hiring_evidence_unavailable");
  if (opts.plan.filters.similarTo) errors.push("similarity_evidence_unavailable");
  if (intent.kind === "company_intelligence" && !findings.some(f => f.intelligence?.history.length)) errors.push("company_history_unavailable");
  const complete = intent.understood && opts.executions.some(e => e.stage === "SYNTHESIS" && e.status === "COMPLETED");
  const status = !complete ? "BLOCKED" : errors.length || !findings.length || findings.some(f => !f.evidence.length || ("intelligence" in f && f.intelligence?.STATUS === "BLOCKED")) ? "PARTIAL" : "COMPLETED";
  let synthesis = !complete ? "Research blocked: " + (errors.join("; ") || "existing agent controls")
    : findings.length ? `Found ${findings.length} stored companies: ${findings.map(f => f.name).join(", ")}. Ranking uses stored confidence and source coverage. Registry verification is reported separately.`
    : "No companies satisfy the available evidence and requested criteria. Missing observations are not proof that no such companies exist.";
  const changes = findings.flatMap(f => (f.intelligence?.changes ?? []).map(c => `${f.name}: ${c.metric} changed from ${c.fromValue} to ${c.toValue} (${c.observedAt}).`));
  if (changes.length) synthesis += ` Observed changes: ${changes.slice(0, 5).join(" ")}`;
  const explanations = findings.flatMap(f => (f.intelligence?.verifiedSignals ?? []).map(s => `${s.explanation.whatHappened} ${s.explanation.whyItMatters}`));
  if (explanations.length) synthesis += ` Evidence-supported signals: ${explanations.slice(0, 5).join(" ")}`;
  const outreachEvents=findings.flatMap(f=>f.outreach?.observations??[]);
  if(outreachEvents.length)synthesis+=` Your account has ${outreachEvents.length} observed outreach events for these companies. These are operational evidence, not verified buying intent or conversions.`;
  if (findings.some(f => !f.evidence.length)) synthesis += " Source evidence is missing for some stored records; their identity remains unverified.";
  if (errors.length && complete) synthesis += ` Evidence gaps: ${errors.join(", ")}.`;
  return { version: "noro.brain.v1", intent, objective: intent.objective, plan: researchPlan(intent), executions: opts.executions,
    STATUS: status, provider: "noro-store", providerCalls: 0, synthesis, findings,
    icp: intent.kind === "lead_research" ? researchIcp(opts.plan) : null,
    provenance: findings.map(f => ({ companyId: f.companyId, evidence: f.evidence })),
    availability: { research: status, paidAcquisition: { STATUS: "BLOCKED", PROVIDER_REQUIRED: "YES", reason: "Explicit provider confirmation and existing gateway required" } },
    errors: errors.map(code => ({ code })),
    actions: findings.length ? [
      { kind: "VERIFY", endpoint: "/api/v1/verify", executed: false, requiresUserAction: true },
      ...(intent.kind === "lead_research" ? [{ kind: "SAVE_ICP_AND_DISCOVER", endpoint: "/api/v1/noro-data/leads/icps", discoveryEndpoint: "/api/v1/noro-data/leads/discover", executed: false, requiresUserAction: true }] : []),
      { kind: "OUTREACH_DRAFT", endpoint: "/api/v1/noro-data/outreach", executed: false, requiresUserAction: true, authorization: "Draft assistance only; sending requires separate explicit approval and all sender controls." },
      { kind: "ENRICHMENT", endpoint: "/api/v1/noro-data/enrichment", executed: false, requiresUserAction: true },
      ...(opts.plan.actions.includes("CREATE_WATCHLIST") ? [{ kind: "CREATE_WATCHLIST", endpoint: "/api/v1/noro-data/watchlists", executed: false, requiresUserAction: true }] : []),
    ] : [],
    outcome: complete ? { kind: "research_completed" as const, matched: findings.length, evidenceCount: findings.reduce((n, f) => n + f.evidence.length, 0), observedAt: new Date().toISOString() } : null,
    memory: { STATUS: "NOT_RECORDED" as string },
  };
}

/** Brain draft assistance uses the same account-scoped service; no send/approval tool is exposed here. */
export async function requestBrainOutreachDraft(service: import("../../outreach/service").OutreachService, accountId:string, input:{campaignId:string;companyId:string;personId:string}) {
  return service.draft(accountId,input);
}
