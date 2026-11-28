import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COMPANIES_HOUSE_ATTRIBUTION,
  COMPANIES_HOUSE_SOURCE,
  createMemoryCompaniesHouseStore,
  lookupCompaniesHouse,
} from "./companies-house";

describe("Companies House lookup", () => {
  it("returns the same UK company id on two searches and does not read the source twice", async () => {
    const store = createMemoryCompaniesHouseStore();
    let calls = 0;
    const read = async () => {
      calls += 1;
      return { legalName: "EXAMPLE UK LTD", status: "active" };
    };
    const first = await lookupCompaniesHouse({
      companyNumber: "1234567",
      retrievedAt: "2026-11-21T00:00:00.000Z",
      read,
      store,
    });
    const second = await lookupCompaniesHouse({
      companyNumber: "01234567",
      retrievedAt: "2026-11-21T01:00:00.000Z",
      read,
      store,
    });
    assert.equal(calls, 1);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) throw new Error("expected profiles");
    assert.equal(first.profile.companyId, "GB:CH:01234567");
    assert.equal(second.profile.companyId, first.profile.companyId);
    assert.equal(second.profile.source, COMPANIES_HOUSE_SOURCE);
    assert.equal(second.profile.sourceUrl, first.profile.sourceUrl);
    assert.equal(second.profile.retrievedAt, first.profile.retrievedAt);
    assert.equal(second.profile.fromStoredRecord, true);
    assert.equal(second.profile.attribution, COMPANIES_HOUSE_ATTRIBUTION);
    assert.match(second.profile.attribution, /Bulk download and resale are off/i);
  });

  it("does not call Companies House when no reader is configured", async () => {
    const result = await lookupCompaniesHouse({
      companyNumber: "01234567",
      retrievedAt: "2026-11-21T00:00:00.000Z",
      store: createMemoryCompaniesHouseStore(),
    });
    assert.deepEqual(result, { ok: false, reason: "key_required" });
  });
});
