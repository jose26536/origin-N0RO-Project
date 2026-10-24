import { z } from "zod";
import { canonicalDomain, getKnowledgeStore } from "../intelligence";
import { getOwnedCorpus } from "../owned-network/corpus";
import { companySatisfies, executePlan, verifyHits } from "../owned-network/agents/retrieve";
import { listPeople } from "../owned-network/people";
import { licenseForProvider } from "../licensing";
import { getRuntime } from "../runtime";
import type { NoroDataStore } from "../store";
import { getCachedVerify, verifyCacheKey } from "../verify/cache";
import { icpPlan, listIcps, serializeLeadWrite, type IcpDefinition } from "./icp";
import type { CanonicalCompany } from "../owned-network/types";
import { chargeCompaniesOnce, launchQuotaContext } from "../launch-quota";
import { capabilityByPath } from "../catalog";
import { getCostEngine } from "../cost-engine";
import { leadSignalFactors } from "../continuous";

export const discoverySchema = z.object({
  icpId: z.string().min(1).max(100), companyId: z.string().min(1).max(200).optional(),
  includePeople: z.boolean().default(false), enrich: z.boolean().default(false),
  confirmPaid: z.boolean().default(false), personId: z.string().min(1).max(200).optional(),
  save: z.boolean().default(false), listId: z.string().min(1).max(200).optional(),
  signalRequired: z.boolean().default(false), rankBySignals: z.boolean().default(false),
}).strict();
type Row = Record<string, unknown>;
export type LeadPerson = {
  id: string; companyId: string; name: string; title: string | null; email: string | null; phone: string | null;
  source: string; provenance: unknown; confidence: number | null; freshness: string | null;
  contactVerification: { emailSyntax: "VALID" | "INVALID" | "UNKNOWN"; deliverability: "NOT_VERIFIED"; phone: "NOT_VERIFIED" };
};
export function blocked(reason: string, providerRequired = false) {
  return { STATUS: "BLOCKED" as const, PROVIDER_REQUIRED: providerRequired ? "YES" : "NO", reason };
}
function obj(value: unknown): Row { return value && typeof value === "object" && !Array.isArray(value) ? value as Row : {}; }
function string(value: unknown): string | null { return typeof value === "string" && value ? value : null; }
function linkedPerson(row: Row, company: { id: string; domain: string | null; name: string }, provider?: string): LeadPerson | null {
  const attrs = obj(row.attributes), provenance = obj(row.provenance ?? attrs.provenance), organization = obj(row.organization);
  // Account-owned contacts must never enter the shared public-corpus preview.
  if (row.accountId || attrs.accountId) return null;
  const belongs = (row.companyId ?? attrs.companyId) === company.id
    || (company.domain && string(organization.primary_domain ?? organization.website_url) && canonicalDomain(String(organization.primary_domain ?? organization.website_url)) === company.domain)
    || (typeof row.organization === "string" && row.organization.toLowerCase() === company.name.toLowerCase());
  if (!belongs) return null;
  const source = string(row.sourceId ?? provenance.sourceId ?? row.source ?? provider);
  const externalId = string(row.externalId ?? provenance.externalId ?? row.providerId);
  const id = string(row.id ?? row.entityId) ?? (source && externalId ? `person:${source}:${externalId}` : null);
  const name = string(row.name ?? row.displayName);
  if (!id || !name || !source) return null;
  const observedAt = string(row.observedAt ?? provenance.observedAt);
  const license = licenseForProvider(source);
  if (license.storagePolicy === "do_not_store") return null;
  if (license.storagePolicy === "ttl_cache_noro_owned" && (!observedAt || Date.parse(observedAt) > Date.now() || Date.now() - Date.parse(observedAt) > license.permittedTtlSeconds * 1000 || !Number.isFinite(Date.parse(observedAt)))) return null;
  const email = string(row.email ?? attrs.email), phone = string(row.phone ?? attrs.phone);
  return {
    id, companyId: company.id, name, title: string(row.title ?? attrs.title), email, phone, source,
    provenance: row.provenance ?? attrs.provenance ?? null,
    confidence: typeof row.confidence === "number" ? row.confidence : null, freshness: observedAt,
    contactVerification: { emailSyntax: !email ? "UNKNOWN" : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "VALID" : "INVALID", deliverability: "NOT_VERIFIED", phone: "NOT_VERIFIED" },
  };
}

/** Read-only reuse by Ask. No quota reservation, writes or provider acquisition. */
export function previewLeadDiscovery(icp: IcpDefinition, companies: CanonicalCompany[]) {
  const plan = icpPlan(icp);
  const hasIndustry = (c: CanonicalCompany) => !icp.filters.industry ||
    (icp.filters.industry.toLowerCase() !== "financial services" || /finance|financial|capital|bank|fintech|payment/i.test(`${c.industry ?? ""} ${c.classification?.industry ?? ""} ${c.description ?? ""}`));
  return { plan, hasIndustry, hits: verifyHits(companies, plan, executePlan(companies.filter(hasIndustry), plan)) };
}

export function storedLeadPeople(company: { id: string; domain: string | null; name: string }, role?: string, publicOnly = false) {
  const rows = [...listPeople(), ...getKnowledgeStore().entities.values()].filter(r => !("type" in r) || r.type === "person") as unknown as Row[];
  const people = rows.map(r => linkedPerson(r, company)).filter((p): p is LeadPerson => Boolean(p && (!role || p.title?.toLowerCase().includes(role.toLowerCase())) && (!publicOnly || (licenseForProvider(p.source).storagePolicy === "reusable_attributed" && licenseForProvider(p.source).redistributionPermitted))));
  return [...new Map(people.map(p => [p.id, p])).values()];
}

export async function discoverLeads(opts: { store: NoroDataStore; accountId: string; requestId: string; input: unknown }) {
  const input = discoverySchema.parse(opts.input);
  const icp = (await listIcps(opts.store, opts.accountId)).find(i => i.id === input.icpId);
  if (!icp) return { status: 404, body: { ok: false, code: "not_found", message: "ICP not found for this account." } };
  if ((input.includePeople || input.enrich) && !input.companyId) return { status: 400, body: { ok: false, code: "invalid_query", message: "Select one qualified companyId for people/enrichment." } };
  if (input.enrich && !input.personId) return { status: 400, body: { ok: false, code: "invalid_query", message: "Select one discovered personId for enrichment." } };
  const lists = await opts.store.listSavedLists(opts.accountId, "leads");
  if (input.listId && !lists.some(l => l.id === input.listId)) return { status: 404, body: { ok: false, code: "not_found", message: "List not found for this account." } };
  const companies = getOwnedCorpus().listCompanies();
  // The existing matcher treats any public issuer as Financial Services. Require actual industry evidence here.
  const { plan, hasIndustry, hits: candidates } = previewLeadDiscovery(icp, companies);
  const hits = candidates.filter(h => !input.signalRequired || leadSignalFactors(h.id).evidenceSupportedSignalCount > 0);
  if (input.rankBySignals) hits.sort((a,b) => leadSignalFactors(b.id).evidenceSupportedSignalCount - leadSignalFactors(a.id).evidenceSupportedSignalCount);
  const selected = input.companyId ? hits.filter(h => h.id === input.companyId) : hits;
  if (input.companyId && !selected.length) return { status: 400, body: { ok: false, code: "not_qualified", message: "Company is not in this ICP's qualified results." } };
  if (selected.length && !await chargeCompaniesOnce(opts.store, await launchQuotaContext(opts.accountId, "leads"), selected.map(h => h.id))) return { status: 402, body: { ok: false, code: "plan_limit", message: "Leads allowance unavailable or exhausted." } };
  const results = selected.map(hit => {
    const company = companies.find(c => c.id === hit.id)!;
    const cached = company.identifiers.lei ? getCachedVerify(verifyCacheKey({ lei: company.identifiers.lei })) : null;
    const verification = cached?.ok && cached.kind === "profile" && cached.profile.fields.lei.value === company.identifiers.lei
      ? { STATUS: "AVAILABLE", profile: cached.profile, freshness: cached.profile.retrievedAt }
      : { ...blocked("Fresh registry verification uses the existing Verify workflow and its allowance."), nextAction: "/api/v1/verify" };
    return { ...hit, score: hit.confidence, rank: hits.indexOf(hit) + 1, reasons: input.rankBySignals ? [...hit.whyMatched, ...leadSignalFactors(hit.id).reasons] : hit.whyMatched,
      provenance: hit.evidence, source: hit.sources, qualification: companySatisfies(company, plan), verification,
      signalFactors: leadSignalFactors(hit.id),
      people: [] as LeadPerson[], peopleDiscovery: blocked("Not requested") as { STATUS: string; PROVIDER_REQUIRED: string; reason: string }, enrichment: blocked("Not requested") as Record<string, unknown> };
  });
  const target = results[0];
  if (target && (input.includePeople || input.enrich)) {
    const company = { id: target.id, domain: target.domain, name: target.name };
    const role = icp.filters.peopleRole?.toLowerCase();
    const normalize = (rows: Row[], provider?: string) => rows.map(r => linkedPerson(r, company, provider)).filter((p): p is LeadPerson => Boolean(p && (!role || p.title?.toLowerCase().includes(role))));
    target.people = storedLeadPeople(company, role);
    target.peopleDiscovery = target.people.length ? { STATUS: "AVAILABLE", PROVIDER_REQUIRED: "NO", reason: "Stored company-linked people" } : blocked("No stored company-linked people; configured provider required.", true);
    if (!target.people.length && input.confirmPaid) {
      const runtime = getRuntime();
      const providers = [runtime.router.get("apollo"), runtime.router.get("coresignal")].filter(p => p);
      const available = await Promise.all(providers.map(async p => !p?.health || await p.health() !== "down"));
      if (available.some(Boolean)) {
        const searched = await runtime.gateway.handle({ sessionAccountId: opts.accountId, category: "people", action: "search", input: { companyId: target.id, company: target.name, domain: target.domain, title: icp.filters.peopleRole, confirmPaid: true } });
        if (searched.ok) {
          target.people = normalize(Array.isArray(searched.data.people) ? searched.data.people as Row[] : [], searched.meta.provider);
          target.peopleDiscovery = target.people.length ? { STATUS: "AVAILABLE", PROVIDER_REQUIRED: "NO", reason: "Provider records with company-link evidence" } : blocked(JSON.stringify(searched.data.availability ?? "No company-linked people; search IDs need explicit collect."), true);
        } else target.peopleDiscovery = blocked(`${searched.code}: ${searched.message}`, true);
      }
    }
    if (input.enrich) {
      const person = target.people.find(p => p.id === input.personId);
      if (!person) target.enrichment = blocked("Person must be discovered and linked to this qualified company.");
      else if (!input.confirmPaid) target.enrichment = blocked("Paid confirmation required.");
      else if (await opts.store.isKilled("people.enrich") || getCostEngine().config.killSwitch) target.enrichment = blocked("Enrichment is paused by an existing kill switch.");
      else if (await opts.store.hitRateLimit(`leads-enrich:${opts.accountId}`, capabilityByPath("people", "enrich")!.rateLimitPerMinute)) target.enrichment = blocked("Enrichment rate limit exceeded.");
      else {
        const { runFundedEnrichment } = await import("../enrichment");
        const enriched = await runFundedEnrichment({ store: opts.store, router: getRuntime().router, accountId: opts.accountId, keyId: "leads", requestId: opts.requestId, product: "leads", action: "people.enrich", input: { full_name: person.name, email: person.email ?? undefined, domain: target.domain }, confirmPaid: true });
        const matching = enriched.entities.find(row => row.canonicalId === person.id && row.company?.id === target.id);
        target.enrichment = enriched.ok && matching ? { STATUS: "AVAILABLE", PROVIDER_REQUIRED: "NO", provider: matching.provider, providerCalls: enriched.providerCalls, persisted: false, verification: matching.verification }
          : { ...blocked("Enrichment blocked or identity unresolved; no verified company-linked match.", true), providerCalls: enriched.providerCalls, details: enriched };
        if (matching && enriched.ok) {
          person.email = matching.email; person.phone = matching.phone;
          person.source = matching.provider; person.confidence = matching.confidence;
          person.provenance = { ...matching.provenance, discovery: person.provenance };
          person.freshness = matching.freshness.observedAt;
          person.contactVerification.emailSyntax = matching.contactVerification.emailSyntax as "VALID" | "INVALID" | "UNKNOWN";
        }
      }
    }
  }

  let savedListId: string | null = null;
  if (input.save && results.length) await serializeLeadWrite(opts.accountId, async () => {
    const current = await opts.store.listSavedLists(opts.accountId, "leads");
    const list = (input.listId ? current.find(l => l.id === input.listId) : current.find(l => l.items.some(i => i.payload.icpId === icp.id))) ?? await opts.store.createSavedList(opts.accountId, icp.name, "leads");
    savedListId = list.id;
    for (const result of results) {
      if (!list.items.some(i => i.kind === "company" && i.entityId === result.id)) await opts.store.addSavedListItem(opts.accountId, list.id, { kind: "company", entityId: result.id, payload: { ...result, people: [], enrichment: undefined, icpId: icp.id } });
      for (const person of result.people) {
        // TTL provider contacts stay transient. Save identity references and evidence, not contact payloads.
        const license = licenseForProvider(person.source);
        const payload = license.storagePolicy === "reusable_attributed" ? { ...person } : { id: person.id, companyId: person.companyId, source: person.source, provenance: person.provenance, freshness: person.freshness, confidence: person.confidence, contactFieldsOmitted: true };
        if (!list.items.some(i => i.kind === "person" && i.entityId === person.id)) await opts.store.addSavedListItem(opts.accountId, list.id, { kind: "person", entityId: person.id, payload: { ...payload, score: result.score, evidence: result.evidence, icpId: icp.id } });
      }
    }
  });
  await opts.store.recordUsage({ accountId: opts.accountId, keyId: "leads", endpoint: "LEADS_RUNS", provider: "noro-store", credits: 0, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok", origin: "STORE_HIT" });
  return { status: 200, body: { ok: true, requestId: opts.requestId, data: {
    icp, companies: results, people: results.flatMap(r => r.people), savedListId,
    qualification: companies.slice(0, 100).map(c => ({ companyId: c.id, ...companySatisfies(c, plan), ...(!hasIndustry(c) ? { ok: false, missing: ["industry_not_observed"] } : {}), ...(input.signalRequired && !leadSignalFactors(c.id).evidenceSupportedSignalCount ? { ok: false, missing: ["signal_not_observed"] } : {}) })),
    qualificationCoverage: { totalCandidates: companies.length, reportedCandidates: Math.min(100, companies.length) },
    ranking: { fields: icp.ranking, scoreField: "confidence", qualityField: "qualityScore" },
    availability: { companyDiscovery: { STATUS: "AVAILABLE", source: "noro-store" }, people: target?.peopleDiscovery ?? blocked("No qualified company selected", true), enrichment: target?.enrichment ?? blocked("Not requested") },
  }, provider: "noro-store" } };
}
