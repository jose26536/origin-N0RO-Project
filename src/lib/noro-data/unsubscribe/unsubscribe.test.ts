import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  applyUnsubscribeToken,
  assertNotSuppressedForSend,
  createUnsubscribeToken,
  isEmailSuppressed,
  resetUnsubscribeState,
  resolveUnsubscribeRequest,
  suppressEmail,
} from "./index";

const ENV = { NORO_UNSUBSCRIBE_SECRET: "unsub-prod-test-secret" };

describe("production unsubscribe + suppression", { concurrency: false }, () => {
  beforeEach(() => {
    resetUnsubscribeState();
    for (const [k, v] of Object.entries(ENV)) process.env[k] = v;
    process.env.NORO_DATA_STORE = "memory";
  });
  afterEach(() => {
    for (const k of Object.keys(ENV)) delete process.env[k];
    delete process.env.NORO_DATA_STORE;
    resetUnsubscribeState();
  });

  it("route exists", () => {
    assert.equal(existsSync("src/app/unsubscribe/page.tsx"), true);
    assert.match(readFileSync("src/app/unsubscribe/page.tsx", "utf8"), /resolveUnsubscribeRequest/);
  });

  it("valid unsubscribe persists suppression; URL has no email", async () => {
    const accountId = "acct_a";
    const email = "seed@noro.test";
    const { token, path } = await createUnsubscribeToken({ accountId, email, campaignId: "c1" }, ENV);
    assert.match(path, /^\/unsubscribe\?t=/);
    assert.equal(path.toLowerCase().includes(email), false);
    const first = await applyUnsubscribeToken(token, { env: ENV });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.already, false);
    assert.equal(await isEmailSuppressed(accountId, email), true);
  });

  it("repeat unsubscribe is idempotent", async () => {
    const accountId = "acct_idem";
    const email = "seed@noro.test";
    const { token } = await createUnsubscribeToken({ accountId, email }, ENV);
    const a = await applyUnsubscribeToken(token, { env: ENV });
    const b = await applyUnsubscribeToken(token, { env: ENV });
    assert.equal(a.ok && b.ok, true);
    if (a.ok && b.ok) {
      assert.equal(a.already, false);
      assert.equal(b.already, true);
      assert.equal(a.suppression.suppressedAt, b.suppression.suppressedAt);
    }
  });

  it("invalid and plain-email requests are denied", async () => {
    assert.equal((await applyUnsubscribeToken("bad", { env: ENV })).ok, false);
    const denied = await resolveUnsubscribeRequest({ email: "x@y.com" }, { env: ENV });
    assert.equal(denied.status, "error");
    if (denied.status === "error") assert.equal(denied.code, "PLAIN_EMAIL_DENIED");
    assert.equal(await isEmailSuppressed("acct_x", "x@y.com"), false);
  });

  it("tampered token is rejected", async () => {
    const accountId = "acct_tamper";
    const email = "seed@noro.test";
    const { token } = await createUnsubscribeToken({ accountId, email }, ENV);
    const cut = token.lastIndexOf(".");
    const tampered = `${token.slice(0, cut)}.${"a".repeat(token.length - cut - 1)}`;
    const result = await applyUnsubscribeToken(tampered, { env: ENV });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "TOKEN_TAMPERED");
    assert.equal(await isEmailSuppressed(accountId, email), false);
  });

  it("cross-tenant suppression isolation", async () => {
    const email = "shared@noro.test";
    const { token } = await createUnsubscribeToken({ accountId: "acct_a", email }, ENV);
    await applyUnsubscribeToken(token, { env: ENV });
    assert.equal(await isEmailSuppressed("acct_a", email), true);
    assert.equal(await isEmailSuppressed("acct_b", email), false);
    await suppressEmail(email, { accountId: "acct_b", reason: "manual" });
    assert.equal(await isEmailSuppressed("acct_b", email), true);
  });

  it("pre-send gate rejects suppressed recipient", async () => {
    const accountId = "acct_send";
    const email = "seed@noro.test";
    const { token } = await createUnsubscribeToken({ accountId, email }, ENV);
    await applyUnsubscribeToken(token, { env: ENV });
    const gate = await assertNotSuppressedForSend(accountId, email);
    assert.equal(gate.ok, false);
    if (!gate.ok) assert.equal(gate.code, "CONTACT_SUPPRESSED");
  });

  it("expired token fails closed", async () => {
    const accountId = "acct_exp";
    const email = "seed@noro.test";
    const { token } = await createUnsubscribeToken({ accountId, email, ttlMs: 1 }, ENV);
    const result = await applyUnsubscribeToken(token, { env: ENV, nowMs: Date.now() + 60_000 });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "TOKEN_EXPIRED");
  });

  it("bare /unsubscribe is idle", async () => {
    assert.equal((await resolveUnsubscribeRequest({}, { env: ENV })).status, "idle");
  });

  it("migration SQL is additive noro_data", () => {
    const sql = readFileSync(
      "prisma/migrations/20260923220000_noro_data_unsubscribe/migration.sql",
      "utf8",
    );
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "NoroDataSuppression"/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "NoroDataUnsubscribeToken"/);
  });
});
