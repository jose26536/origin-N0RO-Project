/**
 * Optional Verify enrichment against the local US registry.
 * Returns source-attributed candidates only — never mailbox verification.
 */
import { createPrismaRegistryRepository } from "./prisma-repository";
import { normaliseRegistryName } from "./normalize";
import { assertRegistryDatabaseUrl } from "./registry-url";
import type { RegistryCompany, RegistryRepository } from "./types";

export type RegistryVerifyCandidate = {
  id: string;
  legalName: string;
  jurisdiction: string;
  companyNumber: string;
  country: string;
  status: string;
  sourceCode: string;
  licenceId: string;
  sourceUrl: string;
  snapshotDate: string;
  fieldStatus: "SINGLE_SOURCE";
  note: string;
};

export async function lookupRegistryForVerify(
  input: { query?: string; companyNumber?: string; limit?: number },
  repo?: RegistryRepository,
): Promise<{ available: boolean; reason?: string; candidates: RegistryVerifyCandidate[] }> {
  const resolved =
    repo ??
    (() => {
      const gate = assertRegistryDatabaseUrl(process.env.NORO_REGISTRY_DATABASE_URL);
      if (!gate.ok) return null;
      return createPrismaRegistryRepository(gate.url);
    })();

  if (!resolved) {
    return {
      available: false,
      reason: "registry_unavailable",
      candidates: [],
    };
  }

  const q = input.query?.trim() ?? "";
  const companyNumber = input.companyNumber?.trim() ?? "";
  if (!companyNumber && normaliseRegistryName(q).length < 3) {
    return { available: true, candidates: [] };
  }

  try {
    const page = await resolved.search({
      q: companyNumber ? undefined : q,
      companyNumber: companyNumber || undefined,
      limit: Math.min(5, Math.max(1, input.limit ?? 5)),
      offset: 0,
    });
    return {
      available: true,
      candidates: page.results.map(toCandidate),
    };
  } catch {
    return { available: false, reason: "registry_error", candidates: [] };
  }
}

function toCandidate(c: RegistryCompany): RegistryVerifyCandidate {
  return {
    id: c.id,
    legalName: c.legalName,
    jurisdiction: c.jurisdiction,
    companyNumber: c.companyNumber,
    country: c.country,
    status: c.status,
    sourceCode: c.source.sourceCode,
    licenceId: c.source.licenceId,
    sourceUrl: c.source.sourceUrl,
    snapshotDate: c.source.snapshotDate,
    fieldStatus: "SINGLE_SOURCE",
    note: "US registry match for identity enrichment only. Not email/mailbox verification.",
  };
}
