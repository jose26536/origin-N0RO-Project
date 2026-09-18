import type { PrismaClient } from "@prisma/client";
import type { CanonicalCompany } from "./types";
import { getOwnedCorpus, type OwnedCorpus } from "./corpus";
import { applyClassification } from "./agents/classify";
import { assessQuality } from "./agents/quality";

const FLUSH_CHUNK = 150;

function parsePayload(raw: string): CanonicalCompany | null {
  try {
    const row = JSON.parse(raw) as CanonicalCompany;
    if (!row?.id || !row?.name) return null;
    return row;
  } catch {
    return null;
  }
}

async function createManyChunked<T extends Record<string, unknown>>(
  write: (chunk: T[]) => Promise<unknown>,
  rows: T[],
  size = FLUSH_CHUNK,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    await write(rows.slice(i, i + size));
  }
}

export async function hydrateOwnedCorpus(
  client: PrismaClient,
  corpus: OwnedCorpus = getOwnedCorpus(),
): Promise<number> {
  try {
    const rows = await client.noroOwnedCompany.findMany();
    let n = 0;
    for (const row of rows) {
      const company = parsePayload(row.payload);
      if (!company) continue;
      corpus.loadCanonical(company);
      n += 1;
    }
    if (n > 0) return n;
    const entities = await client.noroDataEntity.findMany({ where: { type: "company" } });
    for (const entity of entities) {
      if (!entity.id.startsWith("company:own:")) continue;
      let attributes: Record<string, unknown> = {};
      try {
        attributes = JSON.parse(entity.attributes) as Record<string, unknown>;
      } catch {
        attributes = {};
      }
      const identifiers =
        attributes.identifiers && typeof attributes.identifiers === "object"
          ? (attributes.identifiers as Record<string, string>)
          : {};
      const company: CanonicalCompany = {
        id: entity.id,
        name: entity.displayName,
        legalName: typeof attributes.legalName === "string" ? attributes.legalName : entity.displayName,
        domain: typeof attributes.domain === "string" ? attributes.domain : null,
        website: typeof attributes.website === "string" ? attributes.website : null,
        country: typeof attributes.country === "string" ? attributes.country : null,
        region: typeof attributes.region === "string" ? attributes.region : null,
        industry: typeof attributes.industry === "string" ? attributes.industry : null,
        description: typeof attributes.description === "string" ? attributes.description : null,
        companyClass:
          attributes.companyClass === "public_issuer" ||
          attributes.companyClass === "research_institution" ||
          attributes.companyClass === "private_company"
            ? attributes.companyClass
            : "organization",
        identifiers,
        publicProfiles: Array.isArray(attributes.publicProfiles) ? (attributes.publicProfiles as string[]) : [],
        products: Array.isArray(attributes.products) ? (attributes.products as string[]) : [],
        locations: Array.isArray(attributes.locations) ? (attributes.locations as string[]) : [],
        sourceProvenance: Array.isArray(attributes.sourceProvenance)
          ? (attributes.sourceProvenance as CanonicalCompany["sourceProvenance"])
          : [
              {
                sourceId: entity.source.split("+")[0] ?? "noro-store",
                externalId: entity.id,
                observedAt: entity.updatedAt.toISOString(),
                contentHash: entity.id,
              },
            ],
        firstSeenAt: entity.createdAt.toISOString(),
        lastSeenAt: entity.updatedAt.toISOString(),
        confidence: typeof attributes.confidence === "number" ? attributes.confidence : 0.5,
        completeness: typeof attributes.completeness === "number" ? attributes.completeness : 0.4,
        sourceCount: typeof attributes.sourceCount === "number" ? attributes.sourceCount : 1,
        lastVerifiedAt: entity.updatedAt.toISOString(),
        classification: (attributes.classification as CanonicalCompany["classification"]) ?? null,
        quality: (attributes.quality as CanonicalCompany["quality"]) ?? null,
        topics: Array.isArray(attributes.topics) ? (attributes.topics as string[]) : [],
      };
      applyClassification(company);
      assessQuality(company);
      corpus.loadCanonical(company);
      n += 1;
    }
    return n;
  } catch {
    return 0;
  }
}

export async function flushOwnedCorpus(
  client: PrismaClient,
  corpus: OwnedCorpus = getOwnedCorpus(),
): Promise<number> {
  const companies = corpus.listCompanies();
  if (!companies.length) return 0;
  try {
    const rows = companies.map((company) => ({
      id: company.id,
      canonicalId: company.id,
      payload: JSON.stringify(company),
      companyClass: company.companyClass,
      domain: company.domain,
      sourceCount: company.sourceCount,
    }));
    await createManyChunked(
      (chunk) => client.noroOwnedCompany.createMany({ data: chunk, skipDuplicates: true }),
      rows,
    );
    return companies.length;
  } catch {
    return 0;
  }
}

let hydrateInflight: Promise<number> | null = null;
let lastEmptyHydrateAt = 0;

export async function ensureOwnedCorpusReady(): Promise<number> {
  const existing = getOwnedCorpus().listCompanies().length;
  if (existing > 0) return existing;
  if (process.env.NODE_TEST_CONTEXT) return 0;
  if (Date.now() - lastEmptyHydrateAt < 8_000) return 0;
  if (!hydrateInflight) {
    hydrateInflight = (async () => {
      try {
        const { prisma } = await import("@/lib/db");
        const { hydrateKnowledge } = await import("../intelligence-persist");
        await hydrateKnowledge(prisma);
        return await hydrateOwnedCorpus(prisma);
      } catch {
        return 0;
      } finally {
        if (getOwnedCorpus().listCompanies().length === 0) lastEmptyHydrateAt = Date.now();
        hydrateInflight = null;
      }
    })();
  }
  return hydrateInflight;
}
