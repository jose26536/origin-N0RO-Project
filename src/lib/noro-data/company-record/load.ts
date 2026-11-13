import type { RegistryCompany, RegistryRepository } from "../company-data/types";
import { isValidLei, normalizeLei } from "../v4/acquire/gleif/lei";
import { registryTokenForSource, sharedCompanyIdFromRecord, sourceCodeForRegistry } from "./id";

export type SavedCompanyMatch = {
  companyId: string;
  matchedBy: "lei" | "company_number";
  record: RegistryCompany;
};

export type SavedCompanyHit = {
  companyId: string;
  matchedBy: "lei" | "company_number";
  recordId: string;
  legalName: string;
  companyNumber: string;
  country: string;
  registry: string | null;
  sourceCode: string;
  sourceUrl: string;
  licenceId: string;
  snapshotDate: string;
};

export function toSavedCompanyHit(match: SavedCompanyMatch): SavedCompanyHit {
  return {
    companyId: match.companyId,
    matchedBy: match.matchedBy,
    recordId: match.record.id,
    legalName: match.record.legalName,
    companyNumber: match.record.companyNumber,
    country: match.record.country,
    registry: registryTokenForSource(match.record.source.sourceCode),
    sourceCode: match.record.source.sourceCode,
    sourceUrl: match.record.source.sourceUrl,
    licenceId: match.record.source.licenceId,
    snapshotDate: match.record.source.snapshotDate,
  };
}

export type SavedCompanyLoad =
  | ({ available: true; found: true } & SavedCompanyMatch)
  | {
      available: true;
      found: false;
      companyId: string | null;
      reason: "not_found" | "ambiguous" | "unsupported_registry";
      record: null;
    }
  | {
      available: false;
      found: false;
      companyId: null;
      reason: "registry_unavailable" | "registry_error" | "invalid_lei";
      record: null;
    };

async function resolveRepo(repo?: RegistryRepository): Promise<RegistryRepository | null> {
  if (repo) return repo;
  const { assertRegistryDatabaseUrl } = await import("../company-data/registry-url");
  const gate = assertRegistryDatabaseUrl(process.env.NORO_REGISTRY_DATABASE_URL);
  if (!gate.ok) return null;
  const { createPrismaRegistryRepository } = await import("../company-data/prisma-repository");
  return createPrismaRegistryRepository(gate.url);
}

function fromRow(row: RegistryCompany, matchedBy: SavedCompanyMatch["matchedBy"]): SavedCompanyLoad {
  const companyId = sharedCompanyIdFromRecord(row);
  if (!companyId) {
    return { available: true, found: false, companyId: null, reason: "unsupported_registry", record: null };
  }
  return { available: true, found: true, companyId, matchedBy, record: row };
}

/**
 * Load one saved registry company by LEI or official company number.
 * Does not call GLEIF and does not write a row.
 */
export async function loadSavedCompanyForVerify(
  input: { lei?: string; companyNumber?: string; country?: string; registry?: string },
  repo?: RegistryRepository,
): Promise<SavedCompanyLoad> {
  const resolved = await resolveRepo(repo);
  if (!resolved) {
    return { available: false, found: false, companyId: null, reason: "registry_unavailable", record: null };
  }

  const lei = input.lei ? normalizeLei(input.lei) : "";
  if (input.lei && !isValidLei(lei)) {
    return { available: false, found: false, companyId: null, reason: "invalid_lei", record: null };
  }

  try {
    if (lei) {
      const page = await resolved.search({ lei, limit: 2, offset: 0 });
      if (page.results.length > 1) {
        return { available: true, found: false, companyId: null, reason: "ambiguous", record: null };
      }
      if (page.results.length === 1) return fromRow(page.results[0]!, "lei");
      return { available: true, found: false, companyId: lei, reason: "not_found", record: null };
    }

    const companyNumber = (input.companyNumber ?? "").trim();
    if (!companyNumber) {
      return { available: true, found: false, companyId: null, reason: "not_found", record: null };
    }

    const country = input.country?.trim().toUpperCase();
    const registry = input.registry?.trim().toUpperCase();
    let sourceCode: string | undefined;
    if (country || registry) {
      if (!country || !registry) {
        return { available: true, found: false, companyId: null, reason: "unsupported_registry", record: null };
      }
      const mapped = sourceCodeForRegistry(country, registry);
      if (!mapped) {
        return { available: true, found: false, companyId: null, reason: "unsupported_registry", record: null };
      }
      sourceCode = mapped;
    }

    const page = await resolved.search({
      companyNumber,
      country,
      sourceCode,
      limit: 2,
      offset: 0,
    });
    if (page.results.length > 1) {
      return { available: true, found: false, companyId: null, reason: "ambiguous", record: null };
    }
    if (page.results.length === 1) return fromRow(page.results[0]!, "company_number");
    return { available: true, found: false, companyId: null, reason: "not_found", record: null };
  } catch {
    return { available: false, found: false, companyId: null, reason: "registry_error", record: null };
  }
}
