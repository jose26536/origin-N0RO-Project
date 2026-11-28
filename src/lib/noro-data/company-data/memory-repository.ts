import { normaliseRegistryName } from "./normalize";
import type { RegistryCompany, RegistryRepository, RegistrySearchQuery } from "./types";

export function createMemoryRegistryRepository(seed: RegistryCompany[]): RegistryRepository {
  const rows = seed.slice();
  return {
    async search(query: RegistrySearchQuery) {
      const qNorm = query.q ? normaliseRegistryName(query.q) : "";
      let filtered = rows.filter((r) => {
        if (qNorm && !r.nameNormalised.includes(qNorm)) return false;
        if (query.companyNumber && r.companyNumber !== query.companyNumber) return false;
        if (query.lei && (r.lei ?? "").toUpperCase() !== query.lei.toUpperCase()) return false;
        if (query.jurisdiction && r.jurisdiction.toUpperCase() !== query.jurisdiction.toUpperCase()) return false;
        if (query.country && r.country.toUpperCase() !== query.country.toUpperCase()) return false;
        if (query.sourceCode && r.source.sourceCode !== query.sourceCode) return false;
        if (query.status && r.status.toLowerCase() !== query.status.toLowerCase()) return false;
        if (query.companyType && r.companyType.toLowerCase() !== query.companyType.toLowerCase()) return false;
        return true;
      });
      filtered = filtered.sort((a, b) => a.nameNormalised.localeCompare(b.nameNormalised));
      const slice = filtered.slice(query.offset, query.offset + query.limit);
      const next = query.offset + query.limit;
      return {
        results: slice,
        returned: slice.length,
        limit: query.limit,
        offset: query.offset,
        nextOffset: next < filtered.length && next <= 1000 ? next : null,
      };
    },
    async getById(id: string) {
      return rows.find((r) => r.id === id) ?? null;
    },
  };
}

export function fixtureCompanies(): RegistryCompany[] {
  return [
    {
      id: "fix-ny-1",
      legalName: "ACME INDUSTRIAL SUPPLY LLC",
      nameNormalised: "ACME INDUSTRIAL SUPPLY",
      jurisdiction: "NY",
      companyNumber: "1234567",
      country: "US",
      status: "Active",
      companyType: "DOMESTIC LIMITED LIABILITY COMPANY",
      incorporationDate: "2019-01-02",
      registeredAddress: { line1: "1 Example St", postTown: "ALBANY", postcode: "12207" },
      source: {
        sourceCode: "us_ny",
        sourceName: "NY Open Data Active Corporations",
        sourceUrl: "https://data.ny.gov/example",
        sourceRecordId: "1234567",
        licenceId: "us-ny-open-ny",
        datasetTags: ["open_ny"],
        snapshotDate: "2026-10-01",
        updatedAt: "2026-10-18T00:00:00.000Z",
        lastSeenAt: "2026-10-18T00:00:00.000Z",
      },
      fieldVerification: {
        legalName: "SOURCE_ATTRIBUTED",
        registeredAddress: "SOURCE_ATTRIBUTED",
        contacts: "NOT_PRESENT",
      },
      contacts: [],
    },
    {
      id: "fix-fl-1",
      legalName: "WANDERING FOX INC",
      nameNormalised: "WANDERING FOX",
      jurisdiction: "FL",
      companyNumber: "P19000004539",
      country: "US",
      status: "Active",
      companyType: "DOMP",
      incorporationDate: null,
      registeredAddress: { line1: "634 BELLEVIEW BLVD", postTown: "BELLAIR", postcode: "33756" },
      source: {
        sourceCode: "us_fl",
        sourceName: "Florida Sunbiz",
        sourceUrl: "https://search.sunbiz.org/example",
        sourceRecordId: "P19000004539",
        licenceId: "us-fl-sunbiz-informational",
        datasetTags: ["sunbiz_quarterly"],
        snapshotDate: "2026-10-07",
        updatedAt: "2026-10-18T00:00:00.000Z",
        lastSeenAt: "2026-10-18T00:00:00.000Z",
      },
      fieldVerification: {
        legalName: "SOURCE_ATTRIBUTED",
        registeredAddress: "SOURCE_ATTRIBUTED",
        contacts: "NOT_PRESENT",
      },
      contacts: [],
    },
    {
      id: "fix-nyc-hic-1",
      legalName: "EXAMPLE HOME IMPROVEMENT LLC",
      nameNormalised: "EXAMPLE HOME IMPROVEMENT",
      jurisdiction: "NY",
      companyNumber: "NYC-LOB-9990001-DCA",
      country: "US",
      status: "Active",
      companyType: "Home Improvement Contractor",
      incorporationDate: null,
      registeredAddress: {
        line1: "100 EXAMPLE AVE",
        postTown: "BROOKLYN",
        postcode: "11201",
        borough: "Brooklyn",
      },
      source: {
        sourceCode: "us_nyc_lob",
        sourceName: "NYC Legally Operating Businesses",
        sourceUrl: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
        sourceRecordId: "9990001-DCA",
        licenceId: "us-nyc-open-data-tou",
        datasetTags: ["nyc_open_data", "business_license", "nyc_active_hic"],
        snapshotDate: "2026-10-19",
        updatedAt: "2026-10-19T00:00:00.000Z",
        lastSeenAt: "2026-10-19T00:00:00.000Z",
      },
      fieldVerification: {
        legalName: "SOURCE_ATTRIBUTED",
        registeredAddress: "SOURCE_ATTRIBUTED",
        // Organization phones are paid-access-only; public/fixture responses omit values.
        contacts: "NOT_PRESENT",
      },
      contacts: [],
    },
  ];
}
