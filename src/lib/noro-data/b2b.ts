import { canonicalKeyFor } from "./canonical";
import { canonicalDomain, companyEntityId, getKnowledgeStore, websiteEntityId, type KnowledgeStore } from "./intelligence";
import { flattenNormalized, type ProviderRouter } from "./router";
import type { DataLayer, StoreOrigin } from "./data-layer";
import type { CapabilitySpec, ProviderFetchResult } from "./types";
import type { EngineResult } from "./engine";
import { licenseForProvider } from "./licensing";

export type B2bCompany = {
  entityId: string;
  name: string;
  domain: string | null;
  industry: string | null;
  employees: number | null;
  country: string | null;
  source: string;
  providerIds: Record<string, string>;
  provenance: {
    source: string;
    providerId: string;
    storagePolicy: string;
    redistributionPolicy: string;
  };
  signals: Array<{ kind: string; value: number | null; evidence: Record<string, unknown> }>;
  origin: StoreOrigin;
  confidence?: number | null;
  lastChecked?: string | null;
  evidence?: Array<{ sourceId: string; externalId: string; observedAt: string; contentHash: string }>;
  uncertainty?: string[];
};

function success(fields: Record<string, unknown>, costUsd = 0, quotaUnits = 0): Extract<ProviderFetchResult, { ok: true }> {
  const normalized = { fields: {} as Record<string, { provenance: "raw"; value: unknown }> };
  for (const [k, v] of Object.entries(fields)) normalized.fields[k] = { provenance: "raw", value: v };
  return { ok: true, raw: fields, normalized, costUsd, costKind: "ASSUMPTION", quotaUnits };
}

function slug(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
}

export function resolveCompanyId(input: { domain?: string | null; name?: string | null; provider?: string; providerId?: string }) {
  if (input.domain) return companyEntityId(`domain:${canonicalDomain(input.domain)}`);
  if (input.name) return companyEntityId(`name:${slug(input.name)}`);
  return companyEntityId(`${input.provider ?? "src"}:${input.providerId ?? slug("unknown")}`);
}

export function ingestCollectedCompany(
  store: KnowledgeStore,
  row: {
    providerId: string;
    name: string;
    domain?: string | null;
    industry?: string | null;
    employeesCount?: number | null;
    country?: string | null;
    website?: string | null;
    source: string;
  },
) {
  const lic = licenseForProvider(row.providerId);
  const id = resolveCompanyId({ domain: row.domain, name: row.name, provider: row.providerId, providerId: row.name });
  const company = store.upsertEntity({
    id,
    type: "company",
    canonicalKey: id,
    displayName: row.name,
    source: row.source,
    storagePolicy: lic.storagePolicy,
    attributes: {
      domain: row.domain ?? null,
      industry: row.industry ?? null,
      country: row.country ?? null,
      employeesCount: row.employeesCount ?? null,
      aliases: { [row.providerId]: row.name },
    },
  });
  if (row.domain) {
    const site = store.upsertEntity({
      id: websiteEntityId(row.domain),
      type: "website",
      canonicalKey: websiteEntityId(row.domain),
      displayName: row.domain,
      source: row.source,
      storagePolicy: lic.storagePolicy,
      attributes: { domain: row.domain, url: row.website ?? `https://${row.domain}` },
    });
    store.relate({
      fromId: company.id,
      toId: site.id,
      kind: "OWNS",
      confidence: 1,
      method: "deterministic",
      reason: "Company website/domain from provider collect.",
      evidence: { domain: row.domain, provider: row.providerId },
      modelVersion: null,
    });
  }
  if (typeof row.employeesCount === "number" && Number.isFinite(row.employeesCount)) {
    store.appendSnapshot({
      entityId: company.id,
      metric: "employees_count",
      value: row.employeesCount,
      observedAt: new Date().toISOString(),
      source: row.source,
      provenance: JSON.stringify({
        provider: row.providerId,
        attribution: lic.attributionRequirement,
        note: "NORO observation of a customer-funded collect. Not provider historical backfill.",
      }),
      confidence: 1,
    });
    store.computeSignal(company.id, "employees_count");
  }
  return company;
}

export function mergeCompaniesByDomain(rows: B2bCompany[]): B2bCompany[] {
  const byDomain = new Map<string, B2bCompany>();
  const unmatched: B2bCompany[] = [];
  for (const row of rows) {
    if (!row.domain) {
      unmatched.push(row);
      continue;
    }
    const existing = byDomain.get(row.domain);
    if (!existing) {
      byDomain.set(row.domain, { ...row, providerIds: { ...row.providerIds } });
      continue;
    }
    existing.providerIds = { ...existing.providerIds, ...row.providerIds };
    existing.signals = [...existing.signals, ...row.signals];
    existing.source = `${existing.source}+${row.source}`;
    if (!existing.industry && row.industry) existing.industry = row.industry;
    if (existing.employees == null && row.employees != null) existing.employees = row.employees;
  }
  return [...byDomain.values(), ...unmatched];
}

function rankCompanies(rows: B2bCompany[]): B2bCompany[] {
  return [...rows]
    .map((row, idx) => {
      const hiring = row.signals.find((s) => s.kind === "hiring")?.value ?? 0;
      const coverage = Object.keys(row.providerIds).length;
      const score = hiring * 0.6 + coverage * 0.3 + (row.employees ? 0.1 : 0);
      return { row, score, idx };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ row, score }, rank) => ({
      ...row,
      signals: [
        ...row.signals,
        {
          kind: "rank",
          value: rank + 1,
          evidence: {
            score,
            why:
              rank === 0
                ? `${row.name} ranked #1 from stored/joined evidence (hiring activity, source coverage). No fabricated history.`
                : `${row.name} ranked #${rank + 1} from hiring activity and source coverage.`,
          },
        },
      ],
    }));
}

export function isB2bCapability(id: string) {
  return (
    id === "companies.search" ||
    id === "companies.profile" ||
    id === "people.search" ||
    id === "people.enrich" ||
    id === "contacts.enrich" ||
    id === "leads.search"
  );
}

export async function runB2b(opts: {
  spec: CapabilitySpec;
  input: Record<string, unknown>;
  router: ProviderRouter;
  data: DataLayer;
}): Promise<EngineResult> {
  const knowledge = getKnowledgeStore();
  const query = String(opts.input.q ?? opts.input.query ?? opts.input.domain ?? opts.input.name ?? "").trim();
  const availability: Array<{ source: string; status: string; reason: string }> = [];
  if (query) {
    const { recordDemand } = await import("./owned-network/demand");
    recordDemand(query);
  }

  const confirmPaid = Boolean(opts.input.confirmPaid ?? opts.input.confirm ?? opts.input.premium);
  if (!process.env.NODE_TEST_CONTEXT) {
    const { ensureOwnedCorpusReady } = await import("./owned-network/persist");
    await ensureOwnedCorpusReady();
  }
  const { getOwnedCorpus } = await import("./owned-network/corpus");
  const ownedCorpus = getOwnedCorpus();

  if (opts.spec.id === "people.enrich" || opts.spec.id === "contacts.enrich") {
    const { persistPerson, listPeople } = await import("./owned-network/people");
    const q = query.toLowerCase();
    const storedPeople = listPeople().filter(
      (p) => licenseForProvider(p.sourceId).redistributionPermitted && (
        (q.length > 0 && p.name.toLowerCase().includes(q)) ||
        (p.companyId && p.companyId === String(opts.input.companyId ?? "")) ||
        (p.email && p.email.toLowerCase() === q)),
    );
    if (storedPeople.length && !opts.input.refresh) {
      knowledge.recordStoreHit();
      return {
        result: success({
          people: storedPeople,
          origin: "STORE_HIT",
          guessed: false,
          note: "Stored people/contacts only. No provider call.",
        }),
        providerId: "noro-store",
        cached: true,
        origin: "STORE_HIT",
      };
    }
    if (!confirmPaid) {
      return {
        result: success({
          estimate: true,
          confirmRequired: true,
          origin: "EMPTY_HONEST",
          note: "People/contact enrichment is on demand. Confirm with confirmPaid=true and sufficient prepaid credits. Provider was not called.",
          guessed: false,
        }),
        providerId: "noro-store",
        cached: true,
        origin: "DERIVED",
      };
    }
    const { acquireEnrichment, normalizeEnrichment } = await import("./enrichment");
    const acquired = await acquireEnrichment(opts.router, opts.spec.id, opts.input, confirmPaid);
    if (!acquired.result.ok) return { result: acquired.result, providerId: acquired.providerId, cached: false, origin: "UPSTREAM" };
    const fields = flattenNormalized(acquired.result);
    const entities = normalizeEnrichment(acquired.providerId, opts.spec.id, { ...fields.data, fieldProvenance: fields.fieldProvenance });
    // Retain adapter fields and accounting; provider contacts stay transient under existing TTL policies.
    return {
      result: { ...acquired.result, normalized: { fields: { ...acquired.result.normalized.fields,
        enrichment: { provenance: "raw", value: { entities, availability: acquired.availability, provider: acquired.providerId, providerCalls: 1 } },
        guessed: { provenance: "raw", value: false }, origin: { provenance: "raw", value: "REFRESH" },
      } } },
      providerId: acquired.providerId, cached: false, origin: "REFRESH",
    };
  }

  if (opts.spec.id === "companies.profile") {
    const domain = canonicalDomain(String(opts.input.domain ?? query));
    const owned = ownedCorpus
      .listCompanies()
      .find((c) => c.domain === domain || c.id === String(opts.input.id ?? "") || c.identifiers.cik === query);
    const stored =
      (owned ? knowledge.getEntity(owned.id) : undefined) ??
      knowledge.getEntity(companyEntityId(`domain:${domain}`)) ??
      knowledge.getEntity(websiteEntityId(domain)) ??
      knowledge.getEntity(`company:own:dom:${domain}`);
    if (stored) {
      knowledge.recordStoreHit();
      return {
        result: success({
          entity: stored,
          name: stored.displayName,
          domain: typeof stored.attributes.domain === "string" ? stored.attributes.domain : domain,
          origin: "STORE_HIT",
          provenance: { source: stored.source, storagePolicy: stored.storagePolicy },
        }),
        providerId: stored.source.toLowerCase().includes("coresignal") ? "coresignal" : "noro-store",
        cached: true,
        origin: "STORE_HIT",
        source: stored.source,
      };
    }
    const cs = opts.router.get("coresignal");
    if (!cs) {
      return {
        result: {
          ok: false,
          code: "provider_unconfigured",
          message: "Coresignal is not configured.",
          retryable: false,
        },
        providerId: "coresignal",
        cached: false,
        origin: "UPSTREAM",
      };
    }
    const collected = await cs.fetch({ ...opts.input, action: "collect", domain, id: domain });
    if (!collected.ok) {
      return { result: collected, providerId: "coresignal", cached: false, origin: "UPSTREAM" };
    }
    const fields = flattenNormalized(collected).data;
    const company = ingestCollectedCompany(knowledge, {
      providerId: "coresignal",
      name: String(fields.name ?? domain),
      domain: typeof fields.domain === "string" ? fields.domain : domain,
      industry: typeof fields.industry === "string" ? fields.industry : null,
      employeesCount: typeof fields.employeesCount === "number" ? fields.employeesCount : null,
      country: typeof fields.country === "string" ? fields.country : null,
      website: typeof fields.website === "string" ? fields.website : null,
      source: "Coresignal",
    });
    knowledge.recordProviderCall(collected.costUsd);
    return {
      result: success(
        {
          ...fields,
          entity: company,
          origin: "REFRESH",
        },
        collected.costUsd,
        collected.quotaUnits ?? 0,
      ),
      providerId: "coresignal",
      cached: false,
      origin: "REFRESH",
      attribution: typeof fields.attribution === "string" ? fields.attribution : null,
      source: "Coresignal",
      quotaUnits: collected.quotaUnits,
    };
  }

  const storeHits = query ? knowledge.search(query, 20).filter((e) => e.type === "company" || e.type === "person") : [];
  const companies: B2bCompany[] = storeHits
    .filter((e) => e.type === "company")
    .map((e) => ({
      entityId: e.id,
      name: e.displayName,
      domain: typeof e.attributes.domain === "string" ? e.attributes.domain : null,
      industry: typeof e.attributes.industry === "string" ? e.attributes.industry : null,
      employees: typeof e.attributes.employeesCount === "number" ? e.attributes.employeesCount : null,
      country: typeof e.attributes.country === "string" ? e.attributes.country : null,
      source: e.source,
      providerIds: { noro: e.id },
      provenance: {
        source: e.source,
        providerId: "noro-store",
        storagePolicy: e.storagePolicy,
        redistributionPolicy: licenseForProvider(
          e.source.includes("sec-edgar") ? "sec-edgar" : e.source.includes("openalex") ? "openalex" : "noro-store",
        ).redistributionPolicy,
      },
      signals: [],
      origin: "STORE_HIT" as const,
    }));
  const ownedHits = query
    ? ownedCorpus
        .listCompanies()
        .filter((c) => {
          const blob = `${c.name} ${c.domain ?? ""} ${c.identifiers.ticker ?? ""} ${c.id}`.toLowerCase();
          const q = query.toLowerCase();
          return blob.includes(q) || q.split(/\s+/).some((t) => t.length > 3 && blob.includes(t));
        })
        .slice(0, 20)
    : [];
  for (const c of ownedHits) {
    if (companies.some((row) => row.entityId === c.id)) continue;
    companies.push({
      entityId: c.id,
      name: c.name,
      domain: c.domain,
      industry: c.classification?.industry ?? c.industry,
      employees: null,
      country: c.country,
      source: c.sourceProvenance.map((p) => p.sourceId).join("+"),
      providerIds: { noro: c.id },
      provenance: {
        source: c.sourceProvenance[0]?.sourceId ?? "noro-store",
        providerId: "noro-store",
        storagePolicy: "reusable_attributed",
        redistributionPolicy: "permitted",
      },
      signals: [{ kind: "sourceCount", value: c.sourceCount, evidence: { sources: c.sourceProvenance.map((p) => p.sourceId) } }],
      origin: "STORE_HIT",
    });
  }

  if (opts.spec.id === "leads.search") {
    const people = query ? knowledge.search(query, 20).filter((e) => e.type === "person") : [];
    knowledge.recordStoreHit();
    return {
      result: success({
        query,
        companies,
        people: people.map((p) => ({ entityId: p.id, name: p.displayName, source: p.source, attributes: p.attributes })),
        note: "Lead join over the NORO store. Contact enrichment is on demand via people.search + collect.",
        origin: companies.length || people.length ? "STORE_HIT" : "DERIVED",
      }),
      providerId: "noro-store",
      cached: true,
      origin: companies.length || people.length ? "STORE_HIT" : "DERIVED",
      source: "NORO Data Store",
    };
  }

  if (opts.spec.id === "people.search") {
    if (storeHits.some((e) => e.type === "person") && !opts.input.refresh) {
      knowledge.recordStoreHit();
      return {
        result: success({
          query,
          people: storeHits.filter((e) => e.type === "person"),
          ids: [],
          count: storeHits.filter((e) => e.type === "person").length,
          availability,
          origin: "STORE_HIT",
        }),
        providerId: "noro-store",
        cached: true,
        origin: "STORE_HIT",
      };
    }
    const cs = opts.router.get("coresignal");
    const apollo = opts.router.get("apollo");
    let ids: string[] = [];
    let origin: StoreOrigin = "STORE_HIT";
    let providerId = "noro-store";
    let source = "NORO Data Store";
    let apolloResult: Extract<ProviderFetchResult, { ok: true }> | undefined;
    let apolloPeople: Record<string, unknown>[] = [];
    let quotaUnits = 0;
    const storeOnly = opts.input.storeOnly === true || opts.input.storeOnly === "true";
    if (cs && !storeOnly) {
      const searched = await cs.fetch({ ...opts.input, action: "people.search" });
      if (searched.ok) {
        const fields = flattenNormalized(searched).data;
        ids = Array.isArray(fields.ids) ? (fields.ids as string[]) : [];
        origin = "REFRESH";
        providerId = cs.id;
        source = "Coresignal";
        quotaUnits = searched.quotaUnits ?? 0;
        knowledge.recordProviderCall(0);
      } else {
        availability.push({ source: "coresignal", status: searched.code, reason: searched.message });
      }
    }
    if (apollo && confirmPaid && !storeOnly) {
      const ap = await apollo.fetch({ ...opts.input, action: "people.search" });
      if (!ap.ok) {
        availability.push({ source: "apollo", status: ap.code, reason: ap.message });
      } else {
        apolloResult = ap;
        const fields = flattenNormalized(ap).data;
        const observedAt = new Date().toISOString();
        apolloPeople = (Array.isArray(fields.people) ? fields.people : [])
          .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
          .map((row) => ({
            ...row,
            email: typeof row.email === "string" ? row.email : null,
            phone: typeof row.phone === "string" ? row.phone : null,
            guessed: false,
            provenance: {
              sourceId: apollo.id,
              externalId: typeof row.providerId === "string" ? row.providerId : null,
              observedAt,
              storagePolicy: licenseForProvider(apollo.id).storagePolicy,
              attribution: fields.attribution ?? null,
            },
          }));
        origin = "REFRESH";
        providerId = apollo.id;
        source = "Apollo.io";
        quotaUnits += ap.quotaUnits ?? 0;
        knowledge.recordProviderCall(ap.costUsd);
      }
    } else {
      availability.push({
        source: "apollo",
        status: !apollo ? "provider_unconfigured" : storeOnly ? "store_only" : "confirm_required",
        reason: !apollo ? "Apollo provider is not registered." : storeOnly ? "Store-only discovery. Provider was not called." : "Apollo people search is plan-gated and customer-funded. Not called without confirmPaid.",
      });
    }
    const result = success({
        query,
        ids,
        count: ids.length + apolloPeople.length,
        people: [...storeHits.filter((e) => e.type === "person"), ...apolloPeople],
        availability,
        note: "Discovery only. Employee collect/enrich is on demand and customer-funded. Contacts are not bulk-stored.",
      }, apolloResult?.costUsd ?? 0, quotaUnits);
    result.costKind = apolloResult?.costKind ?? "FACT";
    result.quotaBucket = apolloResult?.quotaBucket;
    return {
      result,
      providerId,
      cached: origin === "STORE_HIT",
      origin,
      source,
      quotaUnits,
      attribution: apolloResult ? String(flattenNormalized(apolloResult).data.attribution ?? "Source: Apollo.io") : null,
    };
  }

  // companies.search — owned store first. Paid Apollo only with confirmPaid.
  const cs = opts.router.get("coresignal");
  const apollo = opts.router.get("apollo");
  let ids: string[] = [];
  let origin: StoreOrigin = companies.length ? "STORE_HIT" : "SEARCH";
  let quotaUnits = 0;
  const storeSatisfies = opts.input.storeOnly === true || opts.input.storeOnly === "true" || (companies.length > 0 && !opts.input.refresh && !confirmPaid);
  if (storeSatisfies) {
    knowledge.recordStoreHit();
  } else if (cs) {
    const searched = await cs.fetch({ ...opts.input, action: "search" });
    if (searched.ok) {
      const fields = flattenNormalized(searched).data;
      ids = Array.isArray(fields.ids) ? (fields.ids as string[]) : [];
      origin = companies.length ? "SEARCH" : "REFRESH";
      knowledge.recordProviderCall(0);
      quotaUnits = searched.quotaUnits ?? 0;
    } else {
      availability.push({ source: "coresignal", status: searched.code, reason: searched.message });
    }
  } else {
    availability.push({ source: "coresignal", status: "provider_unconfigured", reason: "Coresignal provider is not registered." });
  }
  if (apollo && confirmPaid && opts.input.storeOnly !== true && opts.input.storeOnly !== "true") {
    const ap = await apollo.fetch({ ...opts.input, action: "companies.search" });
    if (!ap.ok) {
      availability.push({ source: "apollo", status: ap.code, reason: ap.message });
    } else {
      const fields = flattenNormalized(ap).data;
      const rows = Array.isArray(fields.results) ? (fields.results as Array<Record<string, unknown>>) : [];
      for (const row of rows) {
        companies.push({
          entityId: resolveCompanyId({
            domain: typeof row.domain === "string" ? row.domain : null,
            name: String(row.name ?? ""),
            provider: "apollo",
            providerId: String(row.providerId ?? ""),
          }),
          name: String(row.name ?? ""),
          domain: typeof row.domain === "string" && row.domain ? canonicalDomain(row.domain) : null,
          industry: typeof row.industry === "string" ? row.industry : null,
          employees: typeof row.employees === "number" ? row.employees : null,
          country: typeof row.country === "string" ? row.country : null,
          source: "Apollo.io",
          providerIds: { apollo: String(row.providerId ?? "") },
          provenance: {
            source: "Apollo.io",
            providerId: "apollo",
            storagePolicy: licenseForProvider("apollo").storagePolicy,
            redistributionPolicy: licenseForProvider("apollo").redistributionPolicy,
          },
          signals: [],
          origin: "UPSTREAM",
        });
      }
      origin = "REFRESH";
    }
  } else {
    availability.push({
      source: "apollo",
      status: confirmPaid ? "provider_unconfigured" : "confirm_required",
      reason: confirmPaid
        ? "No Apollo provider registered."
        : "Apollo discovery is plan-gated. Not called without confirmPaid. Store-first owned corpus is preferred.",
    });
  }

  if (!storeSatisfies && cs && query) {
    const jobs = await cs.fetch({ action: "jobs.search", company: query, q: query });
    if (jobs.ok) {
      const fields = flattenNormalized(jobs).data;
      const count = Number(fields.count ?? 0);
      if (companies[0]) {
        companies[0].signals.push({
          kind: "hiring",
          value: count,
          evidence: { source: "Coresignal job search (free)", count, observedAt: new Date().toISOString() },
        });
      }
    }
  }

  const requestedLimit = Math.max(1, Math.min(20, Number(opts.input.limit) || 20));
  const merged = rankCompanies(mergeCompaniesByDomain(companies)).slice(0, requestedLimit).map(row => {
    const canonical = ownedCorpus.getCompany(row.entityId);
    return { ...row, confidence: canonical?.confidence ?? null, lastChecked: canonical?.lastVerifiedAt ?? null,
      evidence: canonical?.sourceProvenance ?? [], uncertainty: canonical?.quality?.issues ?? ["Quality review unavailable"] };
  });
  const canonicalKey = canonicalKeyFor(opts.spec.id, opts.input);
  void canonicalKey;
  return {
    result: success({
      query,
      ids,
      companies: merged,
      availability,
      origin,
      note: "Store-first discovery. Collect/profile is a separate customer-funded call. No bulk enrichment.",
    }),
    providerId: cs ? "coresignal" : "noro-store",
    cached: origin === "STORE_HIT",
    origin,
    source: "NORO Data Store",
    quotaUnits,
  };
}
