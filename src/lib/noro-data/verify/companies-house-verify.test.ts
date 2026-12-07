import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runVerify } from "./run";
import {
  createCompaniesHouseClient,
  hitsFromSearch,
  liveCompaniesHouseClient,
  recordFromProfile,
  type CompaniesHouseSearchHit,
} from "../company-record/companies-house-live";
import {
  COMPANIES_HOUSE_ATTRIBUTION,
  createMemoryCompaniesHouseStore,
  type CompaniesHouseRecord,
} from "../company-record/companies-house";

const LEI = "5493001KJTIIGC8Y1R12";

function gleifRecord(name: string, jurisdiction = "GB", registeredAs = "12345678") {
  return {
    data: {
      type: "lei-records",
      id: LEI,
      attributes: {
        lei: LEI,
        entity: {
          legalName: { name, language: "en" },
          legalAddress: { addressLines: ["1 Example Street"], city: "London", country: "GB", postalCode: "EC1A 1BB" },
          headquartersAddress: { addressLines: ["1 Example Street"], city: "London", country: "GB" },
          registeredAt: { id: "RA000585" },
          registeredAs,
          legalForm: { id: "T7N0" },
          status: "ACTIVE",
          jurisdiction,
        },
        registration: {
          status: "ISSUED",
          lastUpdateDate: "2026-01-15T00:00:00Z",
          initialRegistrationDate: "2020-01-01T00:00:00Z",
          nextRenewalDate: "2027-01-01T00:00:00Z",
        },
      },
      relationships: { "direct-parent": { data: null }, "ultimate-parent": { data: null } },
    },
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const EMPTY_GLEIF = async () => json({ data: [] });

describe("Companies House live client (fixture transport)", () => {
  it("sends the key as Basic auth and parses a company profile", async () => {
    let seenAuth = "";
    let seenUrl = "";
    const client = createCompaniesHouseClient({
      apiKey: "test-key",
      fetchImpl: async (url, init) => {
        seenUrl = url;
        seenAuth = String((init?.headers as Record<string, string>).authorization);
        return json({
          company_name: "ACME WIDGETS LIMITED",
          company_status: "active",
          type: "ltd",
          date_of_creation: "2015-03-02",
          registered_office_address: { address_line_1: "2 High Street", locality: "Leeds", postal_code: "LS1 1AA" },
        });
      },
    });
    const record = await client.read("445790");
    assert.equal(seenUrl, "https://api.company-information.service.gov.uk/company/00445790");
    assert.equal(seenAuth, `Basic ${Buffer.from("test-key:").toString("base64")}`);
    assert.deepEqual(record, {
      legalName: "ACME WIDGETS LIMITED",
      status: "active",
      companyType: "ltd",
      incorporatedOn: "2015-03-02",
      registeredAddress: "2 High Street, Leeds, LS1 1AA",
    });
  });

  it("returns null for an unknown company and throws on server errors", async () => {
    const notFound = createCompaniesHouseClient({ apiKey: "k", fetchImpl: async () => json({}, 404) });
    assert.equal(await notFound.read("00000001"), null);
    const broken = createCompaniesHouseClient({ apiKey: "k", fetchImpl: async () => json({}, 500) });
    await assert.rejects(() => broken.read("00000001"));
  });

  it("parses search hits and drops rows without a valid number", () => {
    const hits = hitsFromSearch({
      items: [
        { title: "ACME WIDGETS LIMITED", company_number: "09876543", company_status: "active", address_snippet: "Leeds" },
        { title: "BROKEN ROW", company_number: "not-a-number" },
      ],
    });
    assert.equal(hits.length, 1);
    assert.equal(hits[0]!.companyNumber, "09876543");
    assert.equal(recordFromProfile({ company_status: "active" }), null);
  });

  it("is off without a key", () => {
    assert.equal(liveCompaniesHouseClient({}), null);
    assert.ok(liveCompaniesHouseClient({ COMPANIES_HOUSE_API_KEY: "k" }));
  });
});

describe("Verify with Companies House (fixtures)", () => {
  const acme: CompaniesHouseRecord = {
    legalName: "ACME WIDGETS LIMITED",
    status: "active",
    companyType: "ltd",
    incorporatedOn: "2015-03-02",
    registeredAddress: "2 High Street, Leeds, LS1 1AA",
  };

  it("a UK company number returns a full profile with the shared company id", async () => {
    const result = await runVerify({
      companyNumber: "9876543",
      registry: "CH",
      includeSec: false,
      companiesHouseRead: async (number) => (number === "09876543" ? acme : null),
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    assert.equal(result.ok, true);
    if (!result.ok || result.kind !== "profile") throw new Error("expected profile");
    assert.equal(result.profile.companyId, "GB:CH:09876543");
    assert.equal(result.profile.matchedBy, "COMPANY_NUMBER");
    assert.deepEqual(result.profile.sourcesUsed, ["Companies House"]);
    assert.equal(result.profile.fields.legalName.value, "ACME WIDGETS LIMITED");
    assert.equal(result.profile.fields.entityStatus.value, "Active");
    assert.equal(result.profile.fields.registeredAddress.value, "2 High Street, Leeds, LS1 1AA");
    assert.equal(result.profile.fields.lei.status, "NOT_FOUND");
    assert.equal(result.profile.attribution, COMPANIES_HOUSE_ATTRIBUTION);
  });

  it("a name with no GLEIF match and one exact UK match becomes a UK profile", async () => {
    const search = async (): Promise<CompaniesHouseSearchHit[]> => [
      { companyNumber: "09876543", legalName: "ACME WIDGETS LIMITED", status: "active", companyType: "ltd", incorporatedOn: null, addressSnippet: null },
      { companyNumber: "01111111", legalName: "ACME WIDGETS HOLDINGS LIMITED", status: "active", companyType: "ltd", incorporatedOn: null, addressSnippet: null },
    ];
    const result = await runVerify({
      query: "Acme Widgets",
      includeSec: false,
      fetchImpl: EMPTY_GLEIF,
      companiesHouseRead: async () => acme,
      companiesHouseSearch: search,
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    if (!result.ok || result.kind !== "profile") throw new Error(`expected profile, got ${JSON.stringify(result)}`);
    assert.equal(result.profile.companyId, "GB:CH:09876543");
    assert.equal(result.profile.fields.lei.note, "No GLEIF record matched this name.");
  });

  it("several similar UK names are offered as candidates, never auto-picked", async () => {
    const result = await runVerify({
      query: "Acme",
      includeSec: false,
      fetchImpl: EMPTY_GLEIF,
      companiesHouseRead: async () => acme,
      companiesHouseSearch: async () => [
        { companyNumber: "09876543", legalName: "ACME WIDGETS LIMITED", status: "active", companyType: null, incorporatedOn: null, addressSnippet: "Leeds" },
        { companyNumber: "01111111", legalName: "ACME TOOLS LTD", status: "dissolved", companyType: null, incorporatedOn: null, addressSnippet: "York" },
      ],
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error("expected not_found");
    assert.equal(result.code, "not_found");
    assert.deepEqual(result.ukCandidates?.map((c) => c.companyId), ["GB:CH:09876543", "GB:CH:01111111"]);
  });

  it("cross-verifies a GB GLEIF entity against Companies House", async () => {
    const result = await runVerify({
      lei: LEI,
      includeSec: false,
      fetchImpl: async () => json(gleifRecord("Example Holdings PLC")),
      companiesHouseRead: async (number) =>
        number === "12345678" ? { legalName: "EXAMPLE HOLDINGS PLC", status: "active" } : null,
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    if (!result.ok || result.kind !== "profile") throw new Error("expected profile");
    const p = result.profile;
    assert.equal(p.companyId, LEI);
    assert.equal(p.fields.legalName.status, "CROSS_VERIFIED");
    assert.equal(p.fields.entityStatus.status, "CROSS_VERIFIED");
    assert.equal(p.verificationStatus, "OFFICIAL_SOURCE");
    assert.deepEqual(p.sourcesUsed, ["GLEIF", "Companies House"]);
  });

  it("flags a conflict when Companies House says the company is dissolved", async () => {
    const result = await runVerify({
      lei: LEI,
      includeSec: false,
      fetchImpl: async () => json(gleifRecord("Example Holdings PLC")),
      companiesHouseRead: async () => ({ legalName: "EXAMPLE HOLDINGS PLC", status: "dissolved" }),
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    if (!result.ok || result.kind !== "profile") throw new Error("expected profile");
    assert.equal(result.profile.fields.entityStatus.status, "CONFLICTING");
    assert.equal(result.profile.verificationStatus, "CONFLICTING");
  });

  it("does not call Companies House for a non-UK entity", async () => {
    let calls = 0;
    const result = await runVerify({
      lei: LEI,
      includeSec: false,
      fetchImpl: async () => json(gleifRecord("Beispiel AG", "DE", "HRB 12345")),
      companiesHouseRead: async () => {
        calls += 1;
        return null;
      },
      companiesHouseStore: createMemoryCompaniesHouseStore(),
    });
    if (!result.ok || result.kind !== "profile") throw new Error("expected profile");
    assert.equal(calls, 0);
    assert.deepEqual(result.profile.sourcesUsed, ["GLEIF"]);
  });
});
