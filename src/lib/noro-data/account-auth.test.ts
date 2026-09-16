import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hashPassword,
  issueDataSession,
  parseDataSession,
  passwordsMatch,
  validatePassword,
} from "./account-auth";
import { publicLiveEndpoints } from "./catalog";
import { createMemoryStore } from "./store";

describe("NORO Data account auth", () => {
  it("rejects short passwords and issues signed sessions", async () => {
    assert.ok(validatePassword("short"));
    assert.equal(validatePassword("long-enough-password"), null);
    const token = issueDataSession("acct_abc");
    assert.equal(token.startsWith("nds1."), true);
    assert.equal(parseDataSession(token), "acct_abc");
    assert.equal(parseDataSession("nds1.tampered.sig"), null);
    assert.equal(parseDataSession("acct_legacy"), "acct_legacy");
    const hash = await hashPassword("correct-horse");
    assert.equal(await passwordsMatch("correct-horse", hash), true);
    assert.equal(await passwordsMatch("wrong-password", hash), false);
  });

  it("stores password hashes off the account snapshot", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("auth@example.com");
    assert.equal(await store.getPasswordHash(account.id), null);
    await store.setPasswordHash(account.id, await hashPassword("a-real-password"));
    assert.ok(await store.getPasswordHash(account.id));
    assert.equal("passwordHash" in account, false);
  });

  it("publishes the proven live customer endpoints", () => {
    assert.deepEqual(
      publicLiveEndpoints().map((c) => c.id),
      [
        "fx.latest",
        "fx.convert",
        "web.extract",
        "web.metadata",
        "content.search",
        "entity.profile",
        "market.indicator",
        "search.multi",
        "companies.search",
        "companies.profile",
        "people.search",
        "leads.search",
      ],
    );
  });
});
