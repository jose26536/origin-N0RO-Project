import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { leadCompanyId } from "./lead";

const LEI = "5493001KJTIIGC8Y1R12";

describe("lead company id", () => {
  it("uses the shared LEI instead of creating a second company", () => {
    const first = leadCompanyId({ lei: LEI, country: "GB", companyNumber: "12345678" });
    const second = leadCompanyId({ lei: ` ${LEI.toLowerCase()} `, country: "GB", companyNumber: "12345678" });
    assert.equal(first, LEI);
    assert.equal(second, first);
    assert.equal(first?.startsWith("company:commerce-lei:"), false);
  });

  it("reuses the company id that already exists for that LEI", () => {
    const existing = `company:commerce-lei:${LEI}`;
    const id = leadCompanyId({ lei: LEI, existingIds: [existing] });
    assert.equal(id, existing);
  });

  it("does not pick an id when two companies already use the same LEI", () => {
    const id = leadCompanyId({ lei: LEI, existingIds: ["company-a", "company-b"] });
    assert.equal(id, null);
  });

  it("uses the registry id when the company has no LEI", () => {
    const first = leadCompanyId({ country: "US", registry: "NY", companyNumber: "1234567" });
    const second = leadCompanyId({ country: "us", registry: "ny", companyNumber: "1234567" });
    assert.equal(first, "US:NY:1234567");
    assert.equal(second, first);
  });
});
