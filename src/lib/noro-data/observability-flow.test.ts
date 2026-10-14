import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { User } from "@supabase/supabase-js";
import { observedResponse, observedOAuth, authProduct, authOrigin, accountEventId, type EventSink } from "./observability-flow";
import { appendBehavior, readBehavior, makeBehaviorEvent, safePath, behaviorIdentity, behaviorReport, anonymousId, type BehaviorName } from "./behavior-events";
import { googleCustomerAccountResult, verifiedSupabaseAccount } from "./oauth-account";
import { createMemoryStore } from "./store";

function recorder() {
  const rows: Array<{ event: BehaviorName; accountId?: string; metadata?: Record<string, unknown> }> = [];
  const emit: EventSink = async (event, accountId, metadata) => { rows.push({ event, accountId, metadata }); };
  return { rows, emit };
}
const response = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const user = { id: "fixture-user", email: "fixture@fixture.invalid", email_confirmed_at: "2026-10-07T00:00:00Z", identities: [{ provider: "google" }] } as User;

for (const kind of ["signup", "login"] as const) {
  test(`password ${kind} success records persisted account and session, without response credentials`, async () => {
    const r = recorder();
    await observedResponse(kind, async () => response(200, { ok: true, account: { id: "acct_fixture", email: "private@fixture.invalid" }, token: "private-token" }), r.emit);
    const names = r.rows.map(e => e.event);
    assert.equal(names[0], kind === "signup" ? "SIGNUP_STARTED" : "LOGIN_STARTED");
    assert.ok(names.includes(kind === "signup" ? "PRODUCT_ACCOUNT_CREATED" : "PRODUCT_ACCOUNT_LINKED"));
    assert.ok(names.includes(kind === "signup" ? "SIGNUP_SUCCEEDED" : "LOGIN_SUCCEEDED"));
    assert.equal(names.at(-1), "SESSION_CREATED");
    assert.equal(JSON.stringify(r.rows).includes("private"), false);
  });
  for (const status of [400, 401, 409, 429, 503]) test(`password ${kind} failure ${status} has a safe category and no success`, async () => {
    const r = recorder();
    await observedResponse(kind, async () => response(status, { ok: false, error: "password-and-email-sensitive" }), r.emit);
    assert.equal(r.rows.length, 2); assert.equal(r.rows[1].event, kind === "signup" ? "SIGNUP_FAILED" : "LOGIN_FAILED");
    assert.ok(r.rows[1].metadata?.reason); assert.equal(JSON.stringify(r.rows).includes("sensitive"), false);
  });
}
for (const product of ["verify", "api", "intelligence", "leads"]) {
  test(`${product} successful action requires a successful server result`, async () => {
    const r = recorder(); await observedResponse("product", async () => response(200, { ok: true }), r.emit);
    assert.deepEqual(r.rows.map(e => e.event), ["PRODUCT_ACTION_STARTED", "PRODUCT_ACTION_SUCCEEDED"]);
  });
  test(`${product} unsuccessful action is not activation`, async () => {
    const r = recorder(); await observedResponse("product", async () => response(200, { ok: false, token: "sensitive" }), r.emit);
    assert.deepEqual(r.rows.map(e => e.event), ["PRODUCT_ACTION_STARTED", "PRODUCT_ACTION_FAILED"]);
  });
}
test("nested API failure and ambiguous Verify response never count as successful actions", async () => {
  const r = recorder(); await observedResponse("product", async () => response(200, { ok: true, result: { status: 403 } }), r.emit, body => (body.result as { status: number }).status < 400);
  assert.equal(r.rows.at(-1)?.event, "PRODUCT_ACTION_FAILED");
});
test("unexpected auth error records only a category and rethrows for existing handling", async () => {
  const r = recorder(); await assert.rejects(observedResponse("login", async () => { throw new Error("raw-secret"); }, r.emit));
  assert.equal(r.rows.at(-1)?.metadata?.reason, "UNKNOWN_AUTH_FAILURE"); assert.equal(JSON.stringify(r.rows).includes("raw-secret"), false);
});

for (const created of [true, false]) test(`Google callback ${created ? "creates" : "links"} a real product account before session success`, async () => {
  const r = recorder(); let session = "";
  const result = await observedOAuth({ code: "never-record-this", providerError: false, exchange: async () => {}, account: async onCreate => { if (created) await onCreate(); return { accountId: "acct_fixture", created }; }, session: async id => { session = id; }, emit: r.emit });
  assert.equal(result, "acct_fixture"); assert.equal(session, result);
  assert.ok(r.rows.some(e => e.event === (created ? "SIGNUP_SUCCEEDED" : "PRODUCT_ACCOUNT_LINKED")));
  assert.equal(r.rows.at(-1)?.event, "GOOGLE_OAUTH_CALLBACK_SUCCEEDED");
  assert.equal(JSON.stringify(r.rows).includes("never-record-this"), false);
});
for (const stage of ["provider", "code", "exchange", "link", "create", "session"] as const) test(`Google callback failure at ${stage} is classified safely`, async () => {
  const r = recorder();
  const result = await observedOAuth({ code: stage === "code" ? null : "secret-code", providerError: stage === "provider", exchange: async () => { if (stage === "exchange") throw new Error("secret-provider-payload"); }, account: async onCreate => { if (stage === "create") { await onCreate(); throw new Error("raw-db-error"); } if (stage === "link") throw new Error("raw-link-error"); return { accountId: "acct_fixture", created: false }; }, session: async () => { if (stage === "session") throw new Error("session-token"); }, emit: r.emit });
  assert.equal(result, null); assert.equal(r.rows.some(e => e.event === "GOOGLE_OAUTH_CALLBACK_SUCCEEDED"), false);
  const expected = { provider: "OAUTH_PROVIDER_ERROR", code: "OAUTH_CODE_MISSING", exchange: "OAUTH_EXCHANGE_FAILED", link: "ACCOUNT_LINK_FAILED", create: "ACCOUNT_CREATE_FAILED", session: "SESSION_CREATE_FAILED" }[stage];
  assert.equal(r.rows.find(e => e.event === "GOOGLE_OAUTH_CALLBACK_FAILED")?.metadata?.reason, expected);
  assert.equal(JSON.stringify(r.rows).includes("secret"), false);
});
test("Supabase confirmed identity lazy creation/linking and repeated callbacks do not duplicate accounts", async () => {
  const store = createMemoryStore(); const first = await googleCustomerAccountResult(store, user); const second = await googleCustomerAccountResult(store, user);
  assert.equal(first.created, true); assert.equal(second.created, false); assert.equal(first.account.id, second.account.id);
  assert.equal((await verifiedSupabaseAccount(store, user)).account.id, first.account.id); assert.equal((await store.listAccounts()).length, 1);
});
test("unconfirmed Supabase identity cannot create a product account", async () => {
  const store = createMemoryStore(); await assert.rejects(verifiedSupabaseAccount(store, { ...user, email_confirmed_at: undefined })); assert.equal((await store.listAccounts()).length, 0);
});
test("anonymous context links only current browser IDs; account switch rotates both identifiers", () => {
  const visitor = anonymousId(), session = anonymousId();
  const linked = behaviorIdentity(visitor, session, null, "acct_a"); assert.equal(linked.visitorId, visitor); assert.equal(linked.sessionId, session);
  const switched = behaviorIdentity(visitor, session, "acct_a", "acct_b"); assert.notEqual(switched.visitorId, visitor); assert.notEqual(switched.sessionId, session);
  const loggedOut = behaviorIdentity(visitor, session, "acct_a", null); assert.notEqual(loggedOut.sessionId, session);
});
test("durable auth records survive reading, span all UTC days, and deduplicate identical account-created events", async () => {
  const previous = process.env.NORO_DATA_ROOT; process.env.NORO_DATA_ROOT = await mkdtemp(path.join(os.tmpdir(), "noro-auth-observability-"));
  try {
    const identity = { visitorId: anonymousId(), sessionId: anonymousId(), accountId: "acct_fixture" };
    const create = makeBehaviorEvent({ event: "PRODUCT_ACCOUNT_CREATED", path: "/auth/callback?code=secret", metadata: { eventId: accountEventId("PRODUCT_ACCOUNT_CREATED", identity.accountId), password: "secret", reason: "OAUTH_EXCHANGE_FAILED", token: "secret" } }, identity, new Date("2026-10-05T12:00:00Z"))!;
    await Promise.all([appendBehavior([create]), appendBehavior([create])]);
    await appendBehavior([makeBehaviorEvent({ event: "SIGNUP_SUCCEEDED", path: "/auth" }, identity, new Date("2026-10-06T12:00:00Z"))!]);
    const rows = await readBehavior(new Date("2026-10-04T00:00:00Z"), new Date("2026-10-07T00:00:00Z"));
    assert.equal(rows.length, 2); assert.equal(rows.filter(e => e.event === "PRODUCT_ACCOUNT_CREATED").length, 1);
    assert.equal((await readFile(path.join(process.env.NORO_DATA_ROOT, "behavior", "2026-10-05.jsonl"), "utf8")).includes("secret"), false);
    assert.equal(behaviorReport(rows, new Date("2026-10-04"), new Date("2026-10-07")).FUNNEL.SIGNUPS, 1);
  } finally { if (previous === undefined) delete process.env.NORO_DATA_ROOT; else process.env.NORO_DATA_ROOT = previous; }
});
test("failure reasons are enum-only, client payload cannot spoof account, and starts do not imply signup/activity/payment", () => {
  const identity = { visitorId: anonymousId(), sessionId: anonymousId(), accountId: null };
  const row = makeBehaviorEvent({ event: "SIGNUP_STARTED", accountId: "spoof", path: "/auth?password=secret", metadata: { reason: "email@private.invalid", sessionCookie: "secret", ip: "192.0.2.1" } }, identity)!;
  assert.equal(row.accountId, null); assert.deepEqual(row.metadata, {});
  const report = behaviorReport([row], new Date(Date.now() - 1000), new Date(Date.now() + 1000));
  assert.equal(report.FUNNEL.SIGNUPS, 0); assert.equal(report.FUNNEL.AUTHENTICATED_ACTION_ACCOUNTS, 0); assert.equal(typeof report.FUNNEL.PAYMENT, "string");
});

test("analytics paths cannot persist email/token-bearing detail segments", () => {
  assert.equal(safePath("/auth/callback/private@fixture.invalid?code=secret"), "/auth/callback");
  assert.equal(safePath("/unknown-private-token"), "/");
  assert.equal(safePath("/data/leads/companies/private@fixture.invalid"), "/data/leads/companies");
});

test("Google auth product attribution retains only known product names, never return query contents", () => {
  assert.equal(authProduct("/data/billing?product=verify&code=secret"), "verify");
  assert.equal(authProduct("/data/leads"), "leads");
  assert.equal(authProduct("/intelligence"), "intelligence");
  assert.equal(authProduct("/dashboard?product=private@fixture.invalid"), undefined);
});

test("HTTP 200 with explicitly blocked product availability is not a successful action", async () => {
  const r = recorder();
  await observedResponse("product", async () => response(200, { ok: true, data: { availability: { STATUS: "BLOCKED" } } }), r.emit);
  assert.equal(r.rows.at(-1)?.event, "PRODUCT_ACTION_FAILED");
});
test("OAuth callback and final redirect stay on the host owning PKCE/session cookies", () => {
  const configured = "https://www.n0ro.com";
  const origin = authOrigin("https://n0ro.com/auth/google?next=/verify", configured);
  assert.equal(new URL("/auth/callback", origin).origin, "https://n0ro.com");
  assert.equal(new URL("/verify", origin).origin, "https://n0ro.com");
  assert.equal(authOrigin("https://www.n0ro.com/auth/callback", configured), configured);
});
test("untrusted OAuth origins and nonstandard ports cannot become redirect destinations", () => {
  const configured = "https://www.n0ro.com";
  for (const incoming of ["https://evil.invalid/auth/google", "https://n0ro.com.evil.invalid", "https://n0ro.com:8443", "http://n0ro.com/auth/google"]) assert.equal(authOrigin(incoming, configured), configured);
});

test("persisted account creation remains measurable if a later registration/session step fails", () => {
  const identity = { visitorId: anonymousId(), sessionId: anonymousId(), accountId: "acct_fixture" };
  const now = new Date();
  const rows = [makeBehaviorEvent({ event: "PRODUCT_ACCOUNT_CREATED", path: "/auth" }, identity, now)!, makeBehaviorEvent({ event: "SIGNUP_FAILED", path: "/auth", metadata: { reason: "SESSION_CREATE_FAILED" } }, identity, now)!];
  const report = behaviorReport(rows, new Date(+now - 1), new Date(+now + 1));
  assert.equal(report.FUNNEL.SIGNUPS, 1);
  assert.equal(report.FUNNEL.AUTH_REGISTRATION_SUCCEEDED, 0);
  assert.equal(report.FUNNEL.AUTHENTICATED_ACTION_ACCOUNTS, 0);
});

test('OAuth session failure after account creation does not record signup completion', async () => {
  const r = recorder();
  await observedOAuth({code:'never-log',providerError:false,exchange:async()=>{},account:async create=>{await create();return {accountId:'acct_fixture',created:true}},session:async()=>{throw Error('private-token')},emit:r.emit});
  assert.ok(r.rows.some(e=>e.event==='PRODUCT_ACCOUNT_CREATED'));
  assert.equal(r.rows.some(e=>e.event==='SIGNUP_SUCCEEDED'||e.event==='SESSION_CREATED'),false);
  assert.equal(r.rows.find(e=>e.event==='SIGNUP_FAILED')?.metadata?.reason,'SESSION_CREATE_FAILED');
});

test('verified subject remains in its original tenant when its email changes to another account address', async () => {
  const store = createMemoryStore();
  const first = await verifiedSupabaseAccount(store,user);
  const other = await store.createAccount('other@fixture.invalid');
  const changed = await verifiedSupabaseAccount(store,{...user,email:other.email});
  assert.equal(changed.account.id,first.account.id);assert.notEqual(changed.account.id,other.id);assert.equal(changed.created,false);
});

test('concurrent password registration cannot replace the winning password or create two grants', async () => {
  const store=createMemoryStore();
  const result=await Promise.allSettled(['hash-first','hash-second'].map(passwordHash=>store.createAccount('race@fixture.invalid',{passwordHash,rejectExisting:true})));
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1);
  const account=(await store.listAccounts())[0];
  assert.equal(await store.getPasswordHash(account.id),'hash-first');
  assert.equal((await store.listLedger(account.id)).length,1);
});
