import assert from "node:assert/strict";
import { afterEach, beforeEach, it, mock } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMemoryStore } from "../store";
import { OutreachRepository } from "./repository";
import { TestDeliveryService, TEST_DELIVERY_LEDGER, checkResendSender, type SenderCheck, type TestDeliveryLedger, type TestDeliveryTransport } from "./test-delivery";
import { handleTestDelivery, sameHostOrigin } from "./test-delivery-http";

// TEST ONLY: reserved .invalid addresses, fake transports for fault cases. These tests do not prove live delivery.
const RECIPIENT = "owner-inbox@test-only.invalid", OPERATOR = "operator@test-only.invalid";
let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), "noro-test-delivery-")); mock.method(globalThis, "fetch", async () => { throw Error("REAL_NETWORK_FORBIDDEN_IN_TESTS"); }); });
afterEach(async () => { mock.restoreAll(); await rm(root, { recursive: true, force: true }); });

const passed = (): SenderCheck => ({ checkedAt: new Date().toISOString(), domain: "test-only.invalid", method: "resend_domains_api", resendDomainStatus: "verified", spf: true, dkim: true, dmarc: true, passed: true, blockers: [], warnings: [] });
function fixture(over: { env?: Record<string, string>; transport?: TestDeliveryTransport; sender?: () => SenderCheck; suppressed?: boolean } = {}) {
  const env = { NORO_OUTREACH_TEST_DELIVERY_ENABLED: "true", NORO_OUTREACH_TEST_RECIPIENT: RECIPIENT, NORO_OUTREACH_TEST_OPERATOR_EMAIL: OPERATOR, RESEND_API_KEY: "re_test_only_not_a_key", RESEND_FROM: "N0RO <hello@test-only.invalid>", NORO_OUTREACH_POSTAL_ADDRESS: "Test only street 1, 00000 Nowhere", ...over.env } as NodeJS.ProcessEnv;
  const calls: Parameters<TestDeliveryTransport>[0][] = [];
  const ledger = new OutreachRepository(path.join(root, "test-delivery")), outreach = new OutreachRepository(path.join(root, "outreach"));
  const service = new TestDeliveryService({ env, clock: Date.now, ledger, outreach, transport: async m => { calls.push(m); return over.transport ? over.transport(m) : { ok: true, id: "provider-test-only-1" }; }, senderCheck: async () => (over.sender ?? passed)(), emailStatus: async () => ({ lastEvent: "delivered", error: null }), suppressed: async () => over.suppressed === true });
  return { env, service, calls, ledger, outreach };
}
const approved = async (f: ReturnType<typeof fixture>, account = "acct-op") => { const p = (await f.service.prepare(account))!; return (await f.service.approve(account, p.id, p.digest, true))!; };

it("refuses to prepare until the owner-configured recipient, operator, sender and postal address exist", async () => {
  const f = fixture({ env: { NORO_OUTREACH_TEST_RECIPIENT: "" } });
  await assert.rejects(f.service.prepare("acct-op"), /test_recipient_not_configured/);
  await assert.rejects(fixture({ env: { NORO_OUTREACH_TEST_DELIVERY_ENABLED: "" } }).service.prepare("acct-op"), /test_delivery_disabled/);
  await assert.rejects(fixture({ env: { NORO_OUTREACH_POSTAL_ADDRESS: "" } }).service.prepare("acct-op"), /postal_address_required/);
});

it("preview shows truthful identity and postal address; approval is explicit and bound to the exact digest", async () => {
  const f = fixture(), p = (await f.service.prepare("acct-op"))!;
  assert.equal(p.recipient, RECIPIENT); assert.equal(p.from, "N0RO <hello@test-only.invalid>");
  assert.match(p.body, /one-time delivery test from N0RO/); assert.match(p.body, /Postal address: Test only street 1/); assert.doesNotMatch(p.body, /https?:\/\/(?!n0ro\.com)/);
  assert.equal((p as Record<string, unknown>).idempotencyKey, undefined, "idempotency key is not exposed");
  await assert.rejects(f.service.approve("acct-op", p.id, p.digest, false), /explicit_approval_required/);
  await assert.rejects(f.service.approve("acct-op", p.id, "0".repeat(64), true), /approval_digest_mismatch/);
  await assert.rejects(f.service.send("acct-op", p.id, true), /test_delivery_not_approved/);
  assert.equal(f.calls.length, 0);
});

it("sends exactly once with a durable idempotency key; a second send or a new message is refused", async () => {
  const f = fixture(), a = await approved(f);
  const result = await f.service.send("acct-op", a.id, true);
  assert.equal(result.refused, null); assert.equal(result.record!.deliveryState, "PROVIDER_ACCEPTED");
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].idempotencyKey, `noro-test-delivery/${a.id}`); assert.equal(f.calls[0].to, RECIPIENT);
  await assert.rejects(f.service.send("acct-op", a.id, true), /test_delivery_already_used/);
  await assert.rejects(f.service.prepare("acct-op"), /test_delivery_already_used/);
  assert.equal(f.calls.length, 1);
});

it("provider accepted, provider delivered and inbox receipt stay distinct states", async () => {
  const f = fixture(), a = await approved(f);
  await assert.rejects(f.service.confirmReceipt("acct-op", a.id, true), /test_delivery_not_accepted/);
  await f.service.send("acct-op", a.id, true);
  assert.equal((await f.service.refreshDelivery("acct-op", a.id))!.deliveryState, "PROVIDER_REPORTED_DELIVERED");
  await assert.rejects(f.service.confirmReceipt("acct-op", a.id, false), /explicit_confirmation_required/);
  const c = (await f.service.confirmReceipt("acct-op", a.id, true))!;
  assert.equal(c.deliveryState, "INBOX_RECEIPT_CONFIRMED_BY_OWNER"); assert.equal(c.receipt!.method, "owner_attestation");
});

it("ambiguous provider outcomes are recorded and never retried", async () => {
  for (const transport of [async () => { throw Error("socket hang up"); }, async () => ({ ok: false as const, statusCode: 500, message: "x" }), async () => ({ ok: false as const, statusCode: 429, message: "x" })]) {
    await rm(root, { recursive: true, force: true });
    const f = fixture({ transport }), a = await approved(f), r = await f.service.send("acct-op", a.id, true);
    assert.equal(r.record!.status, "AMBIGUOUS");
    await assert.rejects(f.service.send("acct-op", a.id, true), /test_delivery_already_used/);
    assert.equal(f.calls.length, 1);
  }
});

it("a definitive provider rejection is recorded and still uses the single allowance", async () => {
  const f = fixture({ transport: async () => ({ ok: false, statusCode: 403, message: "domain not verified" }) }), a = await approved(f);
  assert.equal((await f.service.send("acct-op", a.id, true)).record!.error, "provider_rejected_403");
  await assert.rejects(f.service.prepare("acct-op"), /test_delivery_already_used/);
});

it("a crash after the SENDING checkpoint becomes AMBIGUOUS after restart without calling the provider", async () => {
  const f = fixture(), a = await approved(f);
  await f.ledger.transaction(TEST_DELIVERY_LEDGER, async s => { Object.assign((s as TestDeliveryLedger).testDelivery!, { status: "SENDING", providerCalls: 1 }); });
  const restarted = fixture();
  const r = await restarted.service.send("acct-op", a.id, true);
  assert.deepEqual([r.refused, r.record!.status, restarted.calls.length], ["test_delivery_outcome_ambiguous", "AMBIGUOUS", 0]);
});

it("refuses before any provider call: suppressed, researched contact, changed config, unverified or stale sender", async () => {
  const cases: Array<[ReturnType<typeof fixture>, RegExp, ((f: ReturnType<typeof fixture>) => Promise<void>)?]> = [
    [fixture({ suppressed: true }), /CONTACT_SUPPRESSED/],
    [fixture(), /CONTACT_SUPPRESSED/, async f => { await f.outreach.transaction("acct-op", async s => { s.suppressions.push({ email: RECIPIENT, campaignId: null, reason: "OUTREACH_UNSUBSCRIBED" }); }); }],
    [fixture(), /test_recipient_is_researched_contact/, async f => { await f.outreach.transaction("acct-op", async s => { s.phase3 = { leads: [{ email: RECIPIENT } as never], icps: [], credits: [], replies: [], operations: {} }; }); }],
    [fixture({ sender: () => ({ ...passed(), passed: false, blockers: ["dmarc_not_verified"] }) }), /sender_not_verified:dmarc_not_verified/],
    [fixture({ sender: () => ({ ...passed(), checkedAt: new Date(Date.now() - 7_200_000).toISOString() }) }), /sender_check_stale/],
  ];
  for (const [f, refusal, setup] of cases) {
    await rm(root, { recursive: true, force: true });
    const a = await approved(f); await setup?.(f);
    const r = await f.service.send("acct-op", a.id, true);
    assert.match(String(r.refused), refusal); assert.equal(r.record!.status, "APPROVED"); assert.equal(f.calls.length, 0);
  }
  await rm(root, { recursive: true, force: true });
  const a = await approved(fixture());
  const changed = fixture({ env: { NORO_OUTREACH_TEST_RECIPIENT: "someone-else@test-only.invalid" } });
  assert.equal((await changed.service.send("acct-op", a.id, true)).refused, "test_delivery_config_changed");
  assert.equal(changed.calls.length, 0);
});

it("another account cannot read, approve or send the operator's test", async () => {
  const f = fixture(), p = (await f.service.prepare("acct-op"))!;
  const other = await f.service.status("acct-other");
  assert.deepEqual([other.record, other.usedByAnotherAccount], [null, true]);
  await assert.rejects(f.service.approve("acct-other", p.id, p.digest, true), /test_delivery_not_found/);
  await assert.rejects(f.service.prepare("acct-other"), /test_delivery_not_found/);
  await f.service.approve("acct-op", p.id, p.digest, true);
  await assert.rejects(f.service.send("acct-other", p.id, true), /test_delivery_not_found/);
  assert.equal(f.calls.length, 0);
});

it("HTTP: session account must be the configured operator; kill switch pauses it", async () => {
  const f = fixture(), store = createMemoryStore(); mock.method(store, "hitRateLimit", async () => false);
  const op = await store.createAccount(OPERATOR), other = await store.createAccount("other@test-only.invalid");
  assert.equal((await handleTestDelivery(f.service, store, { accountId: null, method: "GET", input: {} })).status, 401);
  assert.equal((await handleTestDelivery(f.service, store, { accountId: other.id, method: "POST", input: { action: "prepare" } })).status, 403);
  const prepared = await handleTestDelivery(f.service, store, { accountId: op.id, method: "POST", input: { action: "prepare" } });
  assert.equal(prepared.status, 200);
  mock.method(store, "isKilled", async (t: string) => t === "outreach");
  assert.equal((await handleTestDelivery(f.service, store, { accountId: op.id, method: "POST", input: { action: "send", id: "x", execute: true } })).status, 423);
  assert.equal(sameHostOrigin("https://n0ro.com", "n0ro.com"), true);
  assert.equal(sameHostOrigin("http://127.0.0.1:3252", "127.0.0.1:3252"), true);
  for (const [origin, host] of [["https://evil.example", "n0ro.com"], [null, "n0ro.com"], ["null", "n0ro.com"], ["https://n0ro.com.evil.example", "n0ro.com"]] as const) assert.equal(sameHostOrigin(origin, host), false);
});

it("sender check: verified domain via API, DNS-only fallback for sending-only keys, missing DMARC blocks", async () => {
  const env = { RESEND_API_KEY: "re_test_only_not_a_key", RESEND_FROM: "N0RO <hello@test-only.invalid>" } as NodeJS.ProcessEnv;
  const dns = (records: Record<string, string>) => async (name: string) => records[name] ? [[records[name]]] : Promise.reject(Object.assign(Error("ENOTFOUND"), { code: "ENOTFOUND" }));
  const all = { "resend._domainkey.test-only.invalid": "p=MIGf", "send.test-only.invalid": "v=spf1 include:amazonses.com ~all", "_dmarc.test-only.invalid": "v=DMARC1; p=none;" };
  const api = (async (url: string) => String(url).endsWith("/domains") ? Response.json({ data: [{ id: "d1", name: "test-only.invalid" }] }) : Response.json({ status: "verified", records: [{ record: "SPF", type: "TXT", name: "send", status: "verified" }, { record: "DKIM", type: "TXT", name: "resend._domainkey", status: "verified" }] })) as typeof fetch;
  const ok = await checkResendSender(env, { fetch: api, resolveTxt: dns(all) });
  assert.deepEqual([ok.method, ok.passed, ok.resendDomainStatus], ["resend_domains_api", true, "verified"]);
  const restricted = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  const fallback = await checkResendSender(env, { fetch: restricted, resolveTxt: dns(all) });
  assert.deepEqual([fallback.method, fallback.passed, fallback.warnings], ["dns_only", true, ["resend_domain_status_unreadable_with_sending_only_key"]]);
  const noDmarc = await checkResendSender(env, { fetch: restricted, resolveTxt: dns({ ...all, "_dmarc.test-only.invalid": "" }) });
  assert.deepEqual([noDmarc.passed, noDmarc.blockers], [false, ["dmarc_not_verified"]]);
});
