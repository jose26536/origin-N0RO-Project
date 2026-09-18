import type { CanonicalCompany, SourceRecord, TypedField } from "../types";

export type StructuredCompany = {
  company: TypedField;
  domain: TypedField | null;
  legalName: TypedField | null;
  country: TypedField | null;
  website: TypedField | null;
  identifiers: Record<string, TypedField>;
  description: TypedField | null;
};

function field(value: string, record: SourceRecord, confidence: number, method: TypedField["extractionMethod"] = "deterministic"): TypedField {
  return {
    value,
    source: record.sourceId,
    sourceId: record.externalId,
    sourceUrl: record.website ?? null,
    observedAt: record.observedAt,
    confidence,
    extractionMethod: method,
  };
}

export function structureRecord(record: SourceRecord): StructuredCompany {
  const identifiers: Record<string, TypedField> = {};
  for (const [k, v] of Object.entries(record.identifiers)) {
    identifiers[k] = field(v, record, k === "cik" || k === "openalex" ? 0.99 : 0.9);
  }
  return {
    company: field(record.name, record, 0.95),
    domain: record.domain ? field(record.domain, record, 0.93) : null,
    legalName: record.legalName ? field(record.legalName, record, 0.9) : null,
    country: record.country ? field(record.country, record, 0.88) : null,
    website: record.website ? field(record.website, record, 0.9) : null,
    identifiers,
    description: record.description ? field(record.description, record, 0.7, "rule") : null,
  };
}

export function structureCompany(company: CanonicalCompany): StructuredCompany {
  const latest = company.sourceProvenance.at(-1);
  const fake: SourceRecord = {
    sourceId: latest?.sourceId ?? "noro-store",
    externalId: latest?.externalId ?? company.id,
    name: company.name,
    legalName: company.legalName,
    domain: company.domain,
    website: company.website,
    country: company.country,
    identifiers: company.identifiers,
    observedAt: company.lastSeenAt,
    raw: {},
    costUsd: 0,
    contentHash: latest?.contentHash ?? company.id,
  };
  return structureRecord(fake);
}
