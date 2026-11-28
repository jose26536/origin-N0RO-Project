import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryRegistryRepository } from "../company-data/memory-repository";
import type { RegistryCompany } from "../company-data/types";
import { isValidLei } from "../v4/acquire/gleif/lei";
import { sharedCompanyId } from "./id";
import { loadSavedCompanyForVerify } from "./load";

const SAMPLE_LEI = "5493001KJTIIGC8Y1R12";

function company(overrides: Partial<RegistryCompany> & Pick<RegistryCompany, "id" | "companyNumber" | "country"> & {
  sourceCode: string;
}): RegistryCompany {
  const { sourceCode, ...rest } = overrides;
  return {
    legalName: "SAMPLE COMPANY",
    nameNormalised: "SAMPLE COMPANY",
    jurisdiction: rest.country === "GB" ? "GB" : "NY",
    status: "Active",
    companyType: "Unknown",
    incorporationDate: null,
    registeredAddress: null,
    fieldVerification: {
      legalName: "SOURCE_ATTRIBUTED",
      registeredAddress: "NOT_PRESENT",
      contacts: "NOT_PRESENT",
    },
    contacts: [],
    ...rest,
    source: {
      sourceCode,
      sourceName: sourceCode,
      sourceUrl: "https://example.test/source",
      sourceRecordId: rest.companyNumber,
      licenceId: "fixture",
      datasetTags: [],
      snapshotDate: "2026-11-12",
      updatedAt: "2026-11-12T00:00:00.000Z",
      lastSeenAt: "2026-11-12T00:00:00.000Z",
    },
  };
}

describe("shared company id", () => {
  it("uses the LEI when one is present, otherwise country, registry, and official number", () => {
    assert.equal(isValidLei(SAMPLE_LEI), true);
    const withLei = sharedCompanyId({
      lei: SAMPLE_LEI,
      country: "US",
      registry: "NY",
      companyNumber: "123456",
    });
    const again = sharedCompanyId({
      lei: ` ${SAMPLE_LEI.toLowerCase()} `,
      country: "US",
      registry: "NY",
      companyNumber: "123456",
    });
    assert.equal(withLei, SAMPLE_LEI);
    assert.equal(again, withLei);
    assert.equal(sharedCompanyId({ country: "US", registry: "NY", companyNumber: "123456" }), "US:NY:123456");
    assert.equal(sharedCompanyId({ country: "gb", registry: "ch", companyNumber: "01234567" }), "GB:CH:01234567");
    assert.equal(sharedCompanyId({ country: "US", registry: "SEC", companyNumber: "0000320193" }), "US:SEC:0000320193");
  });
});

describe("saved company read path", () => {
  const ny = company({
    id: "us_ny:1234567",
    companyNumber: "1234567",
    country: "US",
    jurisdiction: "NY",
    legalName: "ACME INDUSTRIAL SUPPLY LLC",
    sourceCode: "us_ny",
  });
  const sec = company({
    id: "us_sec:0000320193",
    companyNumber: "0000320193",
    country: "US",
    jurisdiction: "US",
    legalName: "SAMPLE EDGAR ISSUER",
    sourceCode: "us_sec",
  });
  const nyWithLei = company({
    id: "us_ny:555",
    companyNumber: "555",
    country: "US",
    jurisdiction: "NY",
    lei: SAMPLE_LEI,
    sourceCode: "us_ny",
  });

  it("returns the same id when the same NY or SEC fixture is loaded twice", async () => {
    const repo = createMemoryRegistryRepository([ny, sec, nyWithLei]);

    const nyFirst = await loadSavedCompanyForVerify({ companyNumber: "1234567", country: "US", registry: "NY" }, repo);
    const nySecond = await loadSavedCompanyForVerify({ companyNumber: "1234567", country: "US", registry: "NY" }, repo);
    assert.equal(nyFirst.found, true);
    assert.equal(nySecond.found, true);
    assert.equal(nyFirst.companyId, "US:NY:1234567");
    assert.equal(nySecond.companyId, nyFirst.companyId);

    const secFirst = await loadSavedCompanyForVerify({ companyNumber: "0000320193", country: "US", registry: "SEC" }, repo);
    const secSecond = await loadSavedCompanyForVerify({ companyNumber: "0000320193", country: "US", registry: "SEC" }, repo);
    assert.equal(secFirst.found, true);
    assert.equal(secSecond.found, true);
    assert.equal(secFirst.companyId, "US:SEC:0000320193");
    assert.equal(secSecond.companyId, secFirst.companyId);
  });

  it("uses the LEI as the id for a saved row looked up by LEI or by company number", async () => {
    const repo = createMemoryRegistryRepository([ny, sec, nyWithLei]);
    const byLei = await loadSavedCompanyForVerify({ lei: SAMPLE_LEI }, repo);
    const byLeiAgain = await loadSavedCompanyForVerify({ lei: SAMPLE_LEI }, repo);
    const byNumber = await loadSavedCompanyForVerify({ companyNumber: "555", country: "US", registry: "NY" }, repo);
    const byNumberAgain = await loadSavedCompanyForVerify({ companyNumber: "555", country: "US", registry: "NY" }, repo);
    assert.equal(byLei.found, true);
    assert.equal(byLei.companyId, SAMPLE_LEI);
    assert.equal(byLeiAgain.companyId, byLei.companyId);
    assert.equal(byNumber.companyId, SAMPLE_LEI);
    assert.equal(byNumberAgain.companyId, byNumber.companyId);
  });

  it("does not pick a company when the same number exists in two registries", async () => {
    const fl = company({
      id: "us_fl:1234567",
      companyNumber: "1234567",
      country: "US",
      jurisdiction: "FL",
      sourceCode: "us_fl",
    });
    const repo = createMemoryRegistryRepository([ny, fl]);
    const ambiguous = await loadSavedCompanyForVerify({ companyNumber: "1234567" }, repo);
    assert.equal(ambiguous.found, false);
    if (!ambiguous.found) assert.equal(ambiguous.reason, "ambiguous");
    const chosen = await loadSavedCompanyForVerify({ companyNumber: "1234567", country: "US", registry: "FL" }, repo);
    assert.equal(chosen.companyId, "US:FL:1234567");
  });
});
