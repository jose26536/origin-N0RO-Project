import { Prisma, PrismaClient } from "@prisma/client";
import { assertRegistryDatabaseUrl, publicRegistryLicenceIds } from "./registry-url";
import { normaliseRegistryName } from "./normalize";
import { mapRegistryRow } from "./map-row";
import type { RegistryRepository, RegistrySearchQuery, RegistrySearchResult, RegistryCompany } from "./types";

let client: PrismaClient | null = null;
let clientUrl: string | null = null;

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function getClient(url: string): PrismaClient {
  if (client && clientUrl === url) return client;
  if (client) {
    void client.$disconnect().catch(() => undefined);
  }
  client = new PrismaClient({
    datasources: { db: { url } },
    log: ["error"],
  });
  clientUrl = url;
  return client;
}

function licenceClause(env: NodeJS.ProcessEnv = process.env): Prisma.Sql | null {
  const ids = publicRegistryLicenceIds(env);
  if (!ids || !ids.length) return null;
  return Prisma.sql`"licenceId" IN (${Prisma.join(ids)})`;
}

export function createPrismaRegistryRepository(dsn = process.env.NORO_REGISTRY_DATABASE_URL): RegistryRepository {
  const gate = assertRegistryDatabaseUrl(dsn);
  if (!gate.ok) {
    return {
      async search() {
        throw Object.assign(new Error(gate.reason), { code: "registry_unavailable" });
      },
      async getById() {
        throw Object.assign(new Error(gate.reason), { code: "registry_unavailable" });
      },
    };
  }
  const db = getClient(gate.url);

  return {
    async search(query: RegistrySearchQuery): Promise<RegistrySearchResult> {
      const clauses: Prisma.Sql[] = [Prisma.sql`1=1`];
      const lic = licenceClause();
      if (lic) clauses.push(lic);
      const qNorm = query.q ? normaliseRegistryName(query.q) : "";
      if (qNorm) {
        const like = `%${escapeLike(qNorm)}%`;
        clauses.push(Prisma.sql`"nameNormalised" LIKE ${like} ESCAPE '\\'`);
      }
      if (query.companyNumber) {
        clauses.push(Prisma.sql`"companyNumber" = ${query.companyNumber}`);
      }
      if (query.lei && /^[A-Z0-9]{20}$/.test(query.lei)) {
        clauses.push(Prisma.sql`facts LIKE ${`%"lei":"${query.lei}"%`}`);
      }
      if (query.jurisdiction) {
        clauses.push(Prisma.sql`jurisdiction = ${query.jurisdiction.toUpperCase()}`);
      }
      if (query.country) {
        clauses.push(Prisma.sql`country = ${query.country.toUpperCase()}`);
      }
      if (query.sourceCode) {
        clauses.push(Prisma.sql`"sourceCode" = ${query.sourceCode}`);
      }
      if (query.status) {
        clauses.push(Prisma.sql`LOWER(status) = LOWER(${query.status})`);
      }
      if (query.companyType) {
        clauses.push(Prisma.sql`LOWER("companyType") = LOWER(${query.companyType})`);
      }
      const where = Prisma.join(clauses, " AND ");
      const rows = await db.$queryRaw<Parameters<typeof mapRegistryRow>[0][]>(
        Prisma.sql`
          SELECT id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
            "incorporationDate", "registeredAddress", source, "sourceUrl", "licenceId", "snapshotDate",
            "datasetTags", "updatedAt", country, "sourceCode", "sourceRecordId", "lastSeenAt", facts
          FROM "NoroRegistryCompany"
          WHERE ${where}
          ORDER BY "nameNormalised" ASC
          LIMIT ${query.limit} OFFSET ${query.offset}`,
      );
      const results = rows.map(mapRegistryRow);
      const nextOffset = results.length === query.limit ? query.offset + query.limit : null;
      return {
        results,
        returned: results.length,
        limit: query.limit,
        offset: query.offset,
        nextOffset: nextOffset != null && nextOffset <= 1000 ? nextOffset : null,
      };
    },

    async getById(id: string): Promise<RegistryCompany | null> {
      const clauses: Prisma.Sql[] = [Prisma.sql`id = ${id}`];
      const lic = licenceClause();
      if (lic) clauses.push(lic);
      const where = Prisma.join(clauses, " AND ");
      const rows = await db.$queryRaw<Parameters<typeof mapRegistryRow>[0][]>(
        Prisma.sql`
          SELECT id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
            "incorporationDate", "registeredAddress", source, "sourceUrl", "licenceId", "snapshotDate",
            "datasetTags", "updatedAt", country, "sourceCode", "sourceRecordId", "lastSeenAt", facts
          FROM "NoroRegistryCompany"
          WHERE ${where}
          LIMIT 1`,
      );
      return rows[0] ? mapRegistryRow(rows[0]) : null;
    },
  };
}
