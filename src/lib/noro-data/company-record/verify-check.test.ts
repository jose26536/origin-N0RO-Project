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
    assert.equal(second.storedVerify?.previousRetrievedAt, null);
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

  it("runs one GLEIF check when two requests for the same LEI overlap", async () => {
    const store = createMemoryVerifyCheckStore();
    let calls = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchImpl = async () => {
      calls += 1;
      await gate;
      return new Response(JSON.stringify(gleifProfile()), {
        status: 200,
        headers: { "content-type": "application/vnd.api+json" },
      });
    };
    const first = runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    const second = runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    await new Promise((resolve) => setTimeout(resolve, 20));
    release();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(calls, 1);
    assert.equal(a.ok && b.ok, true);
    if (!a.ok || a.kind !== "profile" || !b.ok || b.kind !== "profile") throw new Error("expected profiles");
    assert.equal(a.profile.fields.legalName.retrievedAt, b.profile.fields.legalName.retrievedAt);
    assert.equal(a.storedVerify?.saveFailed, false);
  });

  it("keeps the original verification date when a new check is requested", async () => {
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
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store });
    const refreshed = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: store, refresh: true });
    if (!first.ok || first.kind !== "profile" || !second.ok || !refreshed.ok || refreshed.kind !== "profile") {
      throw new Error("expected profiles");
    }
    assert.equal(calls, 2);
    assert.equal(second.storedVerify?.fromStoredRecord, true);
    assert.equal(second.profile.fields.legalName.retrievedAt, first.profile.fields.legalName.retrievedAt);
    assert.notEqual(refreshed.profile.fields.legalName.retrievedAt, first.profile.fields.legalName.retrievedAt);
    assert.equal(refreshed.storedVerify?.previousRetrievedAt, first.profile.fields.legalName.retrievedAt);
    assert.equal(refreshed.storedVerify?.retrievedAt, refreshed.profile.fields.legalName.retrievedAt);
  });

  it("retries a failed save once and reports a save that still fails", async () => {
    let attempts = 0;
    const flaky = createMemoryVerifyCheckStore();
    const original = flaky.save.bind(flaky);
    flaky.save = async (check) => {
      attempts += 1;
      if (attempts === 1) throw new Error("write failed");
      await original(check);
    };
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response(JSON.stringify(gleifProfile()), {
        status: 200,
        headers: { "content-type": "application/vnd.api+json" },
      });
    };
    const recovered = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: flaky });
    assert.equal(attempts, 2);
    assert.equal(recovered.ok, true);
    if (!recovered.ok || recovered.kind !== "profile") throw new Error("expected profile");
    assert.equal(recovered.storedVerify?.saveFailed, false);

    const broken = createMemoryVerifyCheckStore();
    broken.save = async () => {
      throw new Error("write failed");
    };
    const failed = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: broken });
    const again = await runVerify({ lei: LEI, includeSec: false, fetchImpl, recordStore: broken });
    assert.equal(failed.ok && again.ok, true);
    if (!failed.ok || !again.ok) throw new Error("expected profiles");
    assert.equal(failed.storedVerify?.saveFailed, true);
    assert.equal(again.storedVerify?.fromStoredRecord, false);
    assert.equal(calls, 3);
  });
});
