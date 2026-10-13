import {
  companyEntityId,
  getKnowledgeStore,
  websiteEntityId,
  type KnowledgeStore,
} from "../intelligence";
import { licenseForProvider } from "../licensing";
import type { CanonicalCompany, EntityMatch, JobState, OwnedReport, SourceRecord } from "./types";
import { compareRecords, proposeCanonicalId, shouldAutoMerge } from "./resolve";
import { hashMetric, nowIso } from "./util";
import { aiStats } from "./agents/ai";
import { getOrchestrator } from "./agents/orchestrator";
import { applyClassification } from "./agents/classify";
import { assessQuality } from "./agents/quality";
import { peopleCounts } from "./people";

function completeness(c: CanonicalCompany): number {
  const flags = [
    Boolean(c.name),
    Boolean(c.domain),
    Boolean(c.country),
    Boolean(c.website),
    Object.keys(c.identifiers).length >= 2,
    Boolean(c.description),
    c.sourceCount >= 2,
  ];
  return flags.filter(Boolean).length / flags.length;
}

function confidenceOf(c: CanonicalCompany): number {
  let score = 0.5;
  if (c.identifiers.cik) score += 0.2;
  if (c.domain) score += 0.15;
  if (c.identifiers.openalex) score += 0.1;
  if (c.sourceCount >= 2) score += 0.1;
  return Math.min(0.99, score);
}

function classOf(record: SourceRecord): CanonicalCompany["companyClass"] {
  if (record.sourceId === "sec-edgar") return "public_issuer";
  if (record.sourceId === "openalex") return "research_institution";
  if (record.sourceId === "wikidata") return "private_company";
  return "organization";
}

export function createOwnedCorpus(knowledge: KnowledgeStore = getKnowledgeStore()) {
  const raw: SourceRecord[] = [];
  const companies = new Map<string, CanonicalCompany>();
  const matches: EntityMatch[] = [];
  const jobs = new Map<string, JobState>();
  const bySource = new Map<string, { fetched: number; accepted: number; rejected: number; costUsd: number }>();
  const byCik = new Map<string, string>();
  const byDomain = new Map<string, string>();
  const byOpenAlex = new Map<string, string>();
  const byTicker = new Map<string, string>();
  const seenHash = new Set<string>();
  let duplicatesRemoved = 0;

  function stats(sourceId: string) {
    const row = bySource.get(sourceId) ?? { fetched: 0, accepted: 0, rejected: 0, costUsd: 0 };
    bySource.set(sourceId, row);
    return row;
  }

  function indexCompany(company: CanonicalCompany) {
    if (company.identifiers.cik) byCik.set(company.identifiers.cik.replace(/^0+/, ""), company.id);
    if (company.domain) byDomain.set(company.domain, company.id);
    if (company.identifiers.openalex) byOpenAlex.set(company.identifiers.openalex, company.id);
    if (company.identifiers.ticker && !company.identifiers.cik) {
      byTicker.set(`${company.country ?? ""}:${company.identifiers.ticker}`, company.id);
    }
  }

  function findMergeTarget(record: SourceRecord): CanonicalCompany | null {
    const cik = record.identifiers.cik?.replace(/^0+/, "");
    const hitId =
      (cik ? byCik.get(cik) : undefined) ??
      (record.domain ? byDomain.get(record.domain) : undefined) ??
      (record.identifiers.openalex ? byOpenAlex.get(record.identifiers.openalex) : undefined) ??
      (record.identifiers.ticker && !record.identifiers.cik
        ? byTicker.get(`${record.country ?? ""}:${record.identifiers.ticker}`)
        : undefined);
    if (hitId) {
      const existing = companies.get(hitId);
      if (existing) {
        const match = compareRecords(existing, record);
        matches.push({ ...match, leftId: existing.id, rightId: record.externalId });
        if (shouldAutoMerge(match)) return existing;
      }
    }
    return null;
  }

  function emitToGraph(company: CanonicalCompany) {
    const preferred =
      company.sourceProvenance.find((p) => p.sourceId === "sec-edgar" || p.sourceId === "openalex")?.sourceId ??
      company.sourceProvenance[0]?.sourceId ??
      "noro-store";
    const lic = licenseForProvider(preferred);
    const entity = knowledge.upsertEntity({
      id: company.id,
      type: "company",
      canonicalKey: company.id,
      displayName: company.name,
      source: company.sourceProvenance.map((p) => p.sourceId).join("+"),
      storagePolicy: lic.storagePolicy,
      attributes: {
        domain: company.domain,
        legalName: company.legalName,
        country: company.country,
        industry: company.industry,
        description: company.description,
        identifiers: company.identifiers,
        companyClass: company.companyClass,
        sourceCount: company.sourceCount,
        confidence: company.confidence,
        completeness: company.completeness,
        classification: company.classification,
        quality: company.quality,
        topics: company.topics,
        sourceProvenance: company.sourceProvenance,
        products: company.products,
        locations: company.locations,
        publicProfiles: company.publicProfiles,
        website: company.website,
      },
    });
    if (company.domain) {
      const site = knowledge.upsertEntity({
        id: websiteEntityId(company.domain),
        type: "website",
        canonicalKey: websiteEntityId(company.domain),
        displayName: company.domain,
        source: entity.source,
        storagePolicy: lic.storagePolicy,
        attributes: { domain: company.domain },
      });
      knowledge.relate({
        fromId: entity.id,
        toId: site.id,
        kind: "OWNS",
        confidence: 1,
        method: "deterministic",
        reason: "Canonical company owns discovered domain.",
        evidence: { domain: company.domain, sources: company.sourceProvenance.map((p) => p.sourceId) },
        modelVersion: null,
      });
    }
    knowledge.appendSnapshot({
      entityId: entity.id,
      metric: "source_count",
      value: company.sourceCount,
      observedAt: company.lastSeenAt,
      source: entity.source,
      provenance: company.sourceProvenance.map((p) => `${p.sourceId}:${p.externalId}`).join(","),
      confidence: company.confidence,
    });
    knowledge.appendSnapshot({
      entityId: entity.id,
      metric: "profile_hash",
      value: hashMetric(`${company.name}|${company.domain ?? ""}|${company.description ?? ""}`),
      observedAt: company.lastSeenAt,
      source: entity.source,
      provenance: company.sourceProvenance.map((p) => `${p.sourceId}:${p.externalId}`).join(","),
      confidence: company.confidence,
    });
    if (knowledge.history(entity.id, "source_count").length >= 2) {
      knowledge.computeSignal(entity.id, "source_count");
    }
    return entity.id;
  }

  function ingest(record: SourceRecord): { id: string; created: boolean; duplicate: boolean } {
    raw.push(record);
    const s = stats(record.sourceId);
    s.fetched += 1;
    s.costUsd += record.costUsd;
    const dupKey = `${record.sourceId}|${record.externalId}|${record.contentHash}`;
    if (seenHash.has(dupKey)) {
      duplicatesRemoved += 1;
      s.rejected += 1;
      return { id: proposeCanonicalId(record), created: false, duplicate: true };
    }
    seenHash.add(dupKey);
    const target = findMergeTarget(record);
    const observedAt = record.observedAt || nowIso();
    if (target) {
      duplicatesRemoved += 1;
      target.identifiers = { ...target.identifiers, ...record.identifiers };
      if (!target.domain && record.domain) target.domain = record.domain;
      if (!target.website && record.website) target.website = record.website;
      if (!target.country && record.country) target.country = record.country;
      if (!target.description && record.description) target.description = record.description;
      if (!target.legalName && record.legalName) target.legalName = record.legalName;
      if (record.sourceId !== "common-crawl" && record.sourceId !== "noro-fetch" && record.name && record.name !== record.domain) {
        if (target.name === target.domain) target.name = record.name;
      }
      target.sourceProvenance.push({
        sourceId: record.sourceId,
        externalId: record.externalId,
        observedAt,
        contentHash: record.contentHash,
      });
      target.sourceCount = new Set(target.sourceProvenance.map((p) => p.sourceId)).size;
      target.lastSeenAt = observedAt;
      target.lastVerifiedAt = observedAt;
      target.confidence = confidenceOf(target);
      target.completeness = completeness(target);
      applyClassification(target);
      assessQuality(target);
      s.accepted += 1;
      indexCompany(target);
      emitToGraph(target);
      return { id: target.id, created: false, duplicate: false };
    }
    const company: CanonicalCompany = {
      id: proposeCanonicalId(record),
      name: record.name,
      legalName: record.legalName ?? record.name,
      domain: record.domain ?? null,
      website: record.website ?? null,
      country: record.country ?? null,
      region: record.region ?? null,
      industry: record.industry ?? null,
      description: record.description ?? null,
      companyClass: classOf(record),
      identifiers: { ...record.identifiers },
      publicProfiles: record.publicProfiles ?? [],
      products: [],
      locations: record.country ? [record.country] : [],
      sourceProvenance: [
        {
          sourceId: record.sourceId,
          externalId: record.externalId,
          observedAt,
          contentHash: record.contentHash,
        },
      ],
      firstSeenAt: observedAt,
      lastSeenAt: observedAt,
      confidence: 0,
      completeness: 0,
      sourceCount: 1,
      lastVerifiedAt: observedAt,
      classification: null,
      quality: null,
      topics: [],
    };
    company.confidence = confidenceOf(company);
    company.completeness = completeness(company);
    applyClassification(company);
    assessQuality(company);
    companies.set(company.id, company);
    indexCompany(company);
    s.accepted += 1;
    emitToGraph(company);
    return { id: company.id, created: true, duplicate: false };
  }

  function loadCanonical(company: CanonicalCompany): void {
    const copy = { ...company, identifiers: { ...company.identifiers }, sourceProvenance: [...company.sourceProvenance] };
    companies.set(copy.id, copy);
    indexCompany(copy);
  }

  function report(): OwnedReport {
    const list = [...companies.values()];
    const multi = list.filter((c) => c.sourceCount >= 2).length;
    const domains = list.filter((c) => c.domain).length;
    const conflicts = matches.filter((m) => m.decision === "CONFLICT").length;
    const unresolved = matches.filter((m) => m.decision === "UNRESOLVED").length;
    const possible = matches.filter((m) => m.decision === "POSSIBLE_MATCH").length;
    const avg = list.length ? list.reduce((s, c) => s + c.confidence, 0) / list.length : 0;
    const avgSources = list.length ? list.reduce((s, c) => s + c.sourceCount, 0) / list.length : 0;
    const freshness =
      list.length && list.every((c) => c.quality)
        ? list.reduce((s, c) => s + (c.quality?.freshness ?? 0), 0) / list.length
        : list.length
          ? 1
          : 0;
    const fly = knowledge.flywheel();
    const cost = [...bySource.values()].reduce((s, r) => s + r.costUsd, 0);
    const orch = getOrchestrator();
    const ai = aiStats();
    const people = peopleCounts();
    return {
      rawRecords:
        raw.length || list.reduce((sum, company) => sum + Math.max(1, company.sourceProvenance.length), 0),
      canonicalCompanies: list.length,
      publicCompanies: list.filter((c) => c.companyClass === "public_issuer").length,
      privateCompanies: list.filter((c) => c.companyClass === "private_company").length,
      researchInstitutions: list.filter((c) => c.companyClass === "research_institution").length,
      multiSourceCompanies: multi,
      domains,
      people: people.people,
      contacts: people.contacts,
      jobs: 0,
      contentObservations: knowledge.snapshots.filter((s) => s.metric === "profile_hash").length,
      historicalSnapshots: knowledge.snapshots.filter((s) => list.some((c) => c.id === s.entityId)).length,
      changeEvents: knowledge.changes.filter((c) => list.some((co) => co.id === c.entityId)).length,
      signals: knowledge.signals.filter((s) => list.some((c) => c.id === s.entityId)).length,
      duplicatesRemoved,
      conflicts,
      unresolved,
      possibleMatches: possible,
      averageConfidence: avg,
      averageSourceCount: avgSources,
      domainCoverage: list.length ? domains / list.length : 0,
      multiSourceMatchRate: list.length ? multi / list.length : 0,
      freshness,
      conflictRate: matches.length ? conflicts / matches.length : 0,
      unresolvedRate: matches.length ? unresolved / matches.length : 0,
      dedupRate: raw.length ? duplicatesRemoved / raw.length : 0,
      acquisitionCostUsd: cost,
      costPerUsefulCompany: list.length ? cost / list.length : null,
      bySource: Object.fromEntries(bySource),
      storeHitRatio: fly.storeHitRatio,
      providerCallsAvoided: fly.providerCallsAvoided,
      aiCalls: ai.calls,
      aiCostUsd: ai.costUsd,
      aiCacheHitRate: ai.cacheHitRate,
      agentRuns: orch.runs().length,
      policyBlocks: orch.policyBlocks(),
    };
  }

  return {
    ingest,
    loadCanonical,
    report,
    companies,
    raw,
    matches,
    jobs,
    knowledge,
    getCompany(id: string) {
      return companies.get(id) ?? null;
    },
    listCompanies() {
      return [...companies.values()];
    },
  };
}

export type OwnedCorpus = ReturnType<typeof createOwnedCorpus>;

const g = globalThis as unknown as { __noroOwnedCorpus?: OwnedCorpus };

export function getOwnedCorpus(): OwnedCorpus {
  if (!g.__noroOwnedCorpus) g.__noroOwnedCorpus = createOwnedCorpus();
  return g.__noroOwnedCorpus;
}

export function resetOwnedCorpus(knowledge?: KnowledgeStore) {
  g.__noroOwnedCorpus = createOwnedCorpus(knowledge);
  return g.__noroOwnedCorpus;
}

void companyEntityId;
