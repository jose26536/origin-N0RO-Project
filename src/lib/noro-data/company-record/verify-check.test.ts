import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryVerifyCheckStore } from "./verify-check";
import { runVerify } from "../verify/run";

const LEI = "5493001KJTIIGC8Y1R12";

function gleifProfile() {
  return {
    data: {
      type: "lei-records",
      id: LEI,
      attributes: {
        lei: LEI,
        entity: {
          legalName: { name: "Example Holdings PLC", language: "en" },
          legalAddress: { addressLines: ["1 Example Street"], city: "London", country: "GB" },
          headquartersAddress: { addressLines: ["1 Example Street"], city: "London", country: "GB" },
          registeredAs: "12345678",
          status: "ACTIVE",
          jurisdiction: "GB",
        },
        registration: { status: "ISSUED" },
      },
      relationships: {
        "direct-parent": { data: null },
        "ultimate-parent": { data: null },
      },
    },
  };
}

describe("saved Verify check", () => {
  it("shows the stored GLEIF source on the second search", async () => {
    const store = createMemoryVerifyCheckStore();
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response(JSON.stringify(gleifProfile()), {
        status: 200,
        headers: { "content-type": "application/vnd.api+json" },
      });
    };

    const first = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    const second = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });

    assert.equal(calls, 1);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || first.kind !== "profile" || !second.ok || second.kind !== "profile") {
      throw new Error("expected profiles");
    }
    assert.equal(first.storedVerify?.fromStoredRecord, false);
    assert.equal(second.storedVerify?.fromStoredRecord, true);
    assert.equal(second.storedVerify?.source, "GLEIF");
    assert.equal(second.storedVerify?.source, first.storedVerify?.source);
    assert.equal(second.storedVerify?.retrievedAt, first.profile.fields.legalName.retrievedAt);
    assert.equal(second.profile.fields.legalName.value, "Example Holdings PLC");
    assert.equal(second.profile.fields.legalName.sourceUrl, first.profile.fields.legalName.sourceUrl);
    assert.equal(second.storedVerify?.companyId, LEI);
  });

  it("keeps a GLEIF miss with its source and time", async () => {
    const store = createMemoryVerifyCheckStore();
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response("missing", { status: 404 });
    };
    const first = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    const second = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    assert.equal(calls, 1);
    assert.equal(first.ok, false);
    assert.equal(second.ok, false);
    if (first.ok || second.ok) throw new Error("expected misses");
    assert.equal(first.code, "not_found");
    assert.equal(second.code, "not_found");
    assert.equal(second.storedVerify?.source, "GLEIF");
    assert.equal(second.storedVerify?.retrievedAt, first.storedVerify?.retrievedAt);
    assert.equal(second.storedVerify?.fromStoredRecord, true);
  });
});
