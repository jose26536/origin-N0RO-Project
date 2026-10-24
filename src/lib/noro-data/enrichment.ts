import { ProviderRouter, flattenNormalized } from "./router";
import type { DataProvider, ProviderFetchResult } from "./types";
import { apolloPlanSnapshot } from "./providers/apollo";
import { canonicalDomain } from "./intelligence";
import { getOwnedCorpus } from "./owned-network/corpus";
import { listPeople } from "./owned-network/people";
import { getCachedVerify, verifyCacheKey } from "./verify/cache";
import { licenseForProvider } from "./licensing";
import type { NoroDataStore } from "./store";
import { getCostEngine } from "./cost-engine";
import { capabilityByPath } from "./catalog";

type Row = Record<string, unknown>;
const obj = (v: unknown): Row => v && typeof v === "object" && !Array.isArray(v) ? v as Row : {};
const str = (v: unknown): string | null => typeof v === "string" && v.trim() ? v.trim() : null;
const recordId = (v: unknown): string | null => typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);
export type EnrichmentAction = "people.enrich" | "contacts.enrich" | "companies.profile";
export async function enrichmentRegistry(router: ProviderRouter, action: EnrichmentAction, input: Row) {
  const ids = action === "companies.profile" ? ["coresignal", "apollo"] : ["apollo", "coresignal"];
  return Promise.all(ids.map(async id => {
    const provider = router.get(id);
    const providerAction = id === "apollo" && action === "companies.profile" ? "companies.enrich" : action;
    const score = router.scoreCandidates([id], providerAction, { ...input, action: providerAction })[0];
    let health: string = "down";
    if (provider) { try { health = await provider.health(); } catch { health = "down"; } }
    const identityAvailable = id !== "coresignal" || /^\d+$/.test(recordId(input.coresignalId) ?? "");
    const plan = id === "apollo" ? apolloPlanSnapshot().enrich : "unknown";
    return { provider: id, action: providerAction, registered: Boolean(provider), health, identityAvailable, plan,
      estimatedCostUsd: Number.isFinite(score.estimatedCostUsd) ? score.estimatedCostUsd : null,
      eligible: score.available && health !== "down" && identityAvailable && plan !== "plan_blocked",
      STATUS: score.available && health !== "down" && identityAvailable && plan !== "plan_blocked" ? "ELIGIBLE" : "BLOCKED",
      PROVIDER_REQUIRED: "YES", reason: !provider || health === "down" ? "provider_unconfigured_or_down" : !identityAvailable ? "explicit_coresignal_record_id_required" : plan === "plan_blocked" ? "plan_blocked" : !score.available ? "capability_policy_or_circuit_blocked" : "requires_existing_account_controls_and_confirmation" };
  }));
}
export async function selectEnrichment(router: ProviderRouter, action: EnrichmentAction, input: Row, confirmPaid: boolean) {
  const availability = await enrichmentRegistry(router,action,input);
  const candidate = confirmPaid ? availability.find(p=>p.eligible) : undefined;
  return { provider: candidate ? router.get(candidate.provider)! : null, candidate, availability,
    STATUS: candidate ? "AVAILABLE" : "BLOCKED", PROVIDER_REQUIRED: candidate ? "NO" : "YES",
    reason: !confirmPaid ? "confirm_required" : "no_eligible_provider" };
}
export function enrichmentInput(provider: string, action: EnrichmentAction, input: Row): Row {
  const result = { ...input, action: provider === "apollo" && action === "companies.profile" ? "companies.enrich" : action };
  // Canonical NORO IDs and domains are never passed as Coresignal person/collect IDs.
  if (provider === "coresignal") return { ...result, id: input.coresignalId, personId: undefined, companyId: undefined, ids: undefined };
  return result;
}
/** Trusted acquisition primitive: the API gateway or funded wrapper must authorize/reserve first. One paid attempt maximum. */
export async function acquireEnrichment(router: ProviderRouter, action: EnrichmentAction, input: Row, confirmPaid: boolean) {
  const selected = await selectEnrichment(router,action,input,confirmPaid);
  if (!selected.provider) return { ...selected, result: { ok:false, code:selected.reason, message:"Enrichment blocked. No eligible authorized provider; no data fabricated.", retryable:false } as ProviderFetchResult, providerId:"none" };
  const result = await selected.provider.fetch(enrichmentInput(selected.provider.id,action,input));
  return { ...selected, result, providerId:selected.provider.id };
}

export function normalizeEnrichment(provider: string, action: EnrichmentAction, data: Row, observedAt = new Date().toISOString()) {
  const companies = getOwnedCorpus().listCompanies();
  const kind = action === "companies.profile" ? "company" : "person";
  const rows = Array.isArray(data.people) && kind === "person" ? data.people : Array.isArray(data.results) ? data.results : str(data.name ?? data.fullName) ? [data] : [];
  return rows.map(value => {
    const row = obj(value), org = obj(row.organization), provenance = obj(row.provenance);
    const providerRecordId = recordId(row.providerId ?? row.externalId ?? provenance.externalId);
    const name = str(row.name ?? row.fullName), domainRaw = str(kind === "company" ? row.domain ?? row.website : org.primary_domain ?? org.website_url);
    const domain = domainRaw ? canonicalDomain(domainRaw) : null;
    const ids = obj(row.identifiers);
    const strongIds = Object.entries(ids).filter(([key]) => ["lei", "cik", "wikidata", "openalex"].includes(key));
    const matches = companies.filter(c => !strongIds.some(([key,val]) => c.identifiers[key] && c.identifiers[key] !== val)
      && ((domain && c.domain === domain) || strongIds.some(([key,val]) => typeof val === "string" && c.identifiers[key] === val)));
    const company = matches.length === 1 ? matches[0] : null;
    const personMatches = kind === "person" ? listPeople().filter(p => (p.sourceId === provider && providerRecordId === p.externalId) || (company && p.companyId === company.id && p.name.toLowerCase() === name?.toLowerCase())) : [];
    const canonicalId = kind === "company" ? company?.id ?? null : personMatches.length === 1 ? personMatches[0].id : null;
    const lei = company?.identifiers.lei;
    const cached = lei ? getCachedVerify(verifyCacheKey({lei})) : null;
    const verified = cached?.ok && cached.kind === "profile" && cached.profile.fields.lei.value === lei ? cached.profile : null;
    const confidence = typeof row.confidence === "number" && Number.isFinite(row.confidence) && row.confidence >= 0 && row.confidence <= 1 ? row.confidence : null;
    const date = str(row.observedAt ?? provenance.observedAt);
    const sourceObservedAt = date && Number.isFinite(Date.parse(date)) && Date.parse(date) <= Date.parse(observedAt) ? date : null;
    return { kind, canonicalId, identityStatus: canonicalId ? "RESOLVED" : "UNRESOLVED", provider, providerRecordId, externalId:providerRecordId,
      name, legalName:kind === "company" ? str(row.legalName ?? row.legal_name) : null, title:kind === "person" ? str(row.title) : null,
      company:company ? {id:company.id,name:company.name,domain:company.domain} : null,
      domain, identifiers:Object.keys(ids).length ? ids : null, industry:str(row.industry), location:{country:str(row.country),city:str(row.city)},
      email:kind === "person" ? str(row.email) : null, phone:kind === "person" ? str(row.phone) : null, profileUrl:str(row.linkedinUrl ?? row.linkedin_url),
      source:provider, provenance:{sourceId:provider,externalId:providerRecordId,observedAt,sourceObservedAt,fieldProvenance:obj(data.fieldProvenance)},
      confidence, freshness:{observedAt,sourceObservedAt,meaning:sourceObservedAt ? "provider_fetch_time; source date retained separately" : "provider_fetch_time; source observation date unavailable"},
      verification:verified ? {STATUS:"VERIFIED",scope:"company_registry_only",profile:verified} : {STATUS:"UNVERIFIED",scope:"registry"},
      contactVerification:{emailSyntax:str(row.email) ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(row.email)) ? "VALID":"INVALID" : "UNKNOWN",deliverability:"UNVERIFIED",phone:"UNVERIFIED"},
      retention:licenseForProvider(provider).storagePolicy, persisted:false };
  });
}
/** Shared authenticated-product integration for Leads/Brain. Existing premium accounting is authoritative. */
export async function runFundedEnrichment(opts:{store:NoroDataStore;router:ProviderRouter;accountId:string;keyId:string;requestId:string;product:"leads"|"intelligence"|"api";action:EnrichmentAction;input:Row;confirmPaid:boolean}) {
  const blocked = (reason:string) => ({ok:false,STATUS:"BLOCKED",PROVIDER_REQUIRED:"YES",code:reason,providerCalls:0,entities:[],persisted:false});
  const account = await opts.store.getAccount(opts.accountId);
  if (!account || account.killSwitch || await opts.store.isKilled("global") || await opts.store.isKilled(opts.action) || getCostEngine().config.killSwitch) return blocked("account_or_kill_switch_blocked");
  const { activeLaunchContract } = await import("./billing-repository");
  if (!await activeLaunchContract(opts.accountId,opts.product)) return blocked("plan_blocked");
  if (opts.keyId !== "leads" && opts.keyId !== "brain") {
    const key = (await opts.store.listKeys(opts.accountId)).find(k=>k.id===opts.keyId);
    if (!key || key.revokedAt || (key.scopes.length && !key.scopes.includes("*") && !key.scopes.includes(opts.action))) return blocked("forbidden_scope");
  }
  const [category,action] = opts.action.split(".");
  const spec = capabilityByPath(category,action)!;
  if (await opts.store.hitRateLimit(`enrichment:${opts.accountId}:${opts.action}`,spec.rateLimitPerMinute)) return blocked("rate_limited");
  const selected = await selectEnrichment(opts.router,opts.action,opts.input,opts.confirmPaid);
  if (!selected.provider) return {...blocked(selected.reason),availability:selected.availability};
  const provider=selected.provider;
  let fetched:ProviderFetchResult|undefined;
  const wrapped:DataProvider={...provider,fetch:async input=>{fetched=await provider.fetch(input);return fetched;}};
  const {runPremiumEnrichment}=await import("./premium");
  const result=await runPremiumEnrichment({store:opts.store,accountId:opts.accountId,keyId:opts.keyId,requestId:opts.requestId,endpoint:opts.action,provider:wrapped,input:enrichmentInput(provider.id,opts.action,opts.input),catalogCredits:spec.credits,confirmPaid:opts.confirmPaid});
  const success=fetched?.ok ? fetched : undefined;
  const entities=result.ok && result.data ? normalizeEnrichment(provider.id,opts.action,{...result.data,fieldProvenance:success ? flattenNormalized(success).fieldProvenance : {}}) : [];
  if (result.providerCalls) await opts.store.recordUsage({accountId:opts.accountId,keyId:opts.keyId,endpoint:opts.action,provider:provider.id,credits:result.ok && result.route!=="EMPTY_HONEST" ? result.estimate?.noroCredits ?? 0 : 0,cogsUsd:success?.costUsd ?? 0,latencyMs:0,cacheHit:false,status:result.ok ? "ok":"error",origin:"REFRESH",requestId:opts.requestId,providerUnits:success?.quotaUnits ?? fetched?.quotaUnits ?? 0});
  return {...result,STATUS:result.ok && entities.length ? "AVAILABLE":"BLOCKED",PROVIDER_REQUIRED:result.ok && entities.length ? "NO":"YES",provider:provider.id,entities,availability:selected.availability,cost:success ? {amountUsd:success.costUsd,kind:success.costKind} : null,quota:{units:success?.quotaUnits ?? fetched?.quotaUnits ?? null,bucket:success?.quotaBucket ?? null}};
}
