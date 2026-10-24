import assert from "node:assert/strict";
import { afterEach, beforeEach, it, mock } from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createMemoryStore } from "../store";
import { createCampaign, updateCampaign } from "../gtm";
import { resetUnsubscribeState } from "../unsubscribe";
import { CONTACT_REMOVED, enforceContactRetention } from "./contact-retention";
import { sweepContactRetention, startContactRetentionSweeper } from "./retention-sweep";
import { OutreachRepository } from "./repository";
import { OutreachService } from "./service";
import type { OutreachMessage, OutreachReadiness, OutreachState } from "./types";
import type { QualifiedLead } from "../leads/phase3/types";

// TEST ONLY: synthetic contacts on reserved .invalid domains; no network.
const EMAIL = "chief@test-only-shop.invalid", EXPIRES = "2026-10-20T12:00:00.000Z", T = Date.parse(EXPIRES);
let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), "noro-retention-")); process.env.NORO_DATA_ROOT = root; process.env.NORO_DATA_STORE = "memory"; resetUnsubscribeState(); mock.method(globalThis, "fetch", async () => { throw Error("REAL_NETWORK_FORBIDDEN_IN_TESTS"); }); });
afterEach(async () => { mock.restoreAll(); delete process.env.NORO_DATA_ROOT; delete process.env.NORO_DATA_STORE; await rm(root, { recursive: true, force: true }); });

const policy = (expiresAt: string | null) => ({ source: "hunter", storagePolicy: "ttl_cache_noro_owned" as const, rightsConfirmed: true, customerUsePermitted: true, expiresAt, attribution: null });
const provenance = (email = EMAIL, expiresAt: string | null = EXPIRES) => ({ person: { personId: "person:wikidata:Q9990500001", fullName: "Test Only Chief", source: "wikidata" }, email: { email, source: "hunter", policy: policy(expiresAt) }, verification: { status: "VERIFIED", providerReference: "hunter:email-verifier:x" } });
function message(id: string, status: OutreachMessage["status"], campaignId = "campaign:test-only", email = EMAIL, expiresAt: string | null = EXPIRES): OutreachMessage {
  return { id, accountId: "acct-test-only", campaignId, contactId: "person:wikidata:Q9990500001", companyId: "company:test-only", step: 0, waitHours: 0, subject: `Observed changes (for ${email})`, body: `Facts.\nReply to ${email.toUpperCase()} if useful.`, sender: "Sender <s@test-only.invalid>", recipient: email, target: { companyId: "company:test-only", personId: "person:wikidata:Q9990500001", email, name: "Test Only Chief", companyName: "Test Only Ltd", title: "Founder", source: "hunter", provenance: provenance(email, expiresAt), confidence: 0, freshness: "2026-07-22T12:00:00.000Z" }, evidence: { whyNow: [{ preparedFacts: ["2 products were added."] }] }, personalizationStatus: "EVIDENCE_BACKED", explanation: "draft only", status, createdAt: "2026-10-01T00:00:00.000Z", approvalId: status === "APPROVED" || status === "QUEUED" ? "approval:test-only" : null, scheduledAt: status === "QUEUED" ? "2026-10-21T00:00:00.000Z" : null, attempt: 0, idempotencyKey: `k/${id}`, providerId: null, sendingAt: null, sentAt: null, lastError: null, unsubscribeToken: status === "QUEUED" ? "tok" : null, wireBody: status === "QUEUED" ? `body\n${EMAIL}` : null, replyAddress: null, conversationId: "c" };
}
function state(): OutreachState {
  const lead = { leadId: "lead:test-only", accountId: "acct-test-only", companyId: "company:test-only", personId: "person:wikidata:Q9990500001", email: EMAIL, emailVerificationStatus: "VERIFIED", status: "OUTREACH_READY", blockers: [], updatedAt: "", contactProvenance: provenance() } as unknown as QualifiedLead;
  return {
    phase3: { leads: [lead], icps: [], credits: [], replies: [], operations: { "draft-op": { digest: "d", status: "SUCCEEDED", result: { recipient: EMAIL } } } },
    messages: [message("m-draft", "DRAFT"), message("m-approved", "APPROVED"), message("m-queued", "QUEUED", "campaign:test-only")],
    approvals: [{ id: "approval:test-only", campaignId: "campaign:test-only", accountId: "acct-test-only", messageIds: ["m-approved", "m-queued"], digest: "x", campaignDigest: "y", approvedAt: "2026-10-02T00:00:00.000Z", authorizeSend: true }],
    events: [{ id: "e1", eventId: "k", accountId: "acct-test-only", campaignId: "campaign:test-only", messageId: "m-draft", contactId: "p", companyId: "c", evidenceHash: "h", kind: "OUTREACH_DRAFT_CREATED", at: "2026-10-01T00:00:00.000Z", source: `noro (${EMAIL})`, providerId: null }],
    disabledCampaigns: [], suppressions: [{ email: EMAIL, campaignId: null, reason: "OUTREACH_UNSUBSCRIBED" }],
  };
}
const outsideSuppressions = (s: OutreachState) => JSON.stringify({ ...s, suppressions: [] }).toLowerCase().includes(EMAIL);

it("boundary: nothing changes 1 ms before expiry; at expiry every contact copy goes, history and suppression stay", () => {
  const s = state();
  assert.equal(enforceContactRetention(s, T - 1).changed, false);
  assert.ok(outsideSuppressions(s));
  const r = enforceContactRetention(s, T);
  assert.deepEqual([r.leadsPurged, r.messagesRedacted, r.approvalsRevoked, r.changed], [1, 3, 1, true]);
  assert.equal(outsideSuppressions(s), false, "no copy of the address left outside the suppression list");
  assert.deepEqual(s.suppressions, [{ email: EMAIL, campaignId: null, reason: "OUTREACH_UNSUBSCRIBED" }], "opt-out kept separately");
  const lead = s.phase3!.leads[0];
  assert.deepEqual([lead.email, lead.status, lead.contactProvenance, lead.blockers], [null, "PERSON_FOUND", undefined, ["CONTACT_CACHE_EXPIRED"]]);
  for (const m of s.messages) {
    assert.deepEqual([m.recipient, m.target.email, m.wireBody, m.unsubscribeToken, m.contactExpiredAt, m.lastError === "contact_retention_expired"], ["", "", null, null, EXPIRES, true]);
    assert.equal(m.status, "DRAFT", "approved and queued payloads are not preserved");
    assert.equal(m.approvalId, null);
    assert.ok(m.body.includes(CONTACT_REMOVED) && m.body.startsWith("Facts."), "non-contact body text retained");
    assert.deepEqual(m.evidence, { whyNow: [{ preparedFacts: ["2 products were added."] }] });
    assert.equal(m.target.name, "Test Only Chief");
  }
  assert.equal(s.approvals.length, 0);
  assert.equal(s.retentionLog?.length, 1);
  assert.ok(!JSON.stringify(s.retentionLog).includes("@"));
});

it("idempotent: a second pass changes nothing and adds no log entry", () => {
  const s = state(); enforceContactRetention(s, T); const once = JSON.stringify(s);
  const again = enforceContactRetention(s, T + 86_400_000);
  assert.equal(again.changed, false); assert.equal(JSON.stringify(s), once);
});

it("a ttl contact without an expiry is treated as expired; an address still lawfully held elsewhere is not scrubbed there", () => {
  const s = state(); s.messages = [message("m-no-expiry", "DRAFT", "campaign:test-only", "other@test-only-shop.invalid", null), message("m-fresh", "DRAFT", "campaign:b", EMAIL, "2027-01-01T00:00:00.000Z")];
  s.phase3!.leads = []; enforceContactRetention(s, T);
  assert.equal(s.messages[0].recipient, ""); assert.equal(s.messages[1].recipient, EMAIL);
  assert.ok(s.messages[1].body.toLowerCase().includes(EMAIL), "fresh copy untouched");
});

it("repository enforces on read without waiting for a sweep, and persists on the next transaction", async () => {
  let now = T - 1; const repository = new OutreachRepository(path.join(root, "outreach"), () => now);
  await repository.transaction("acct-test-only", async s => { Object.assign(s, state()); });
  now = T;
  const read = await repository.read("acct-test-only");
  assert.equal(read.messages[0].recipient, ""); assert.equal(read.phase3!.leads[0].email, null);
  const file = path.join(root, "outreach", createHash("sha256").update("acct-test-only").digest("hex") + ".json");
  assert.ok((await readFile(file, "utf8")).includes(EMAIL), "read alone does not write");
  await repository.transaction("acct-test-only", async () => undefined);
  assert.equal(JSON.stringify({ ...JSON.parse(await readFile(file, "utf8")), suppressions: [] }).includes(EMAIL), false);
});

it("approval and sending are blocked after expiry through the real service", async () => {
  const store = createMemoryStore(), account = await store.createAccount("retention@test-only.invalid"); mock.method(store, "hitRateLimit", async () => false);
  const list = await store.createSavedList(account.id, "TEST ONLY", "leads");
  let c = await createCampaign(store, account.id, { name: "TEST ONLY", listId: list.id }); c = (await updateCampaign(store, account.id, c.id, { steps: [{ id: "e1", type: "email", waitHours: 0, subject: "", body: "" }] }))!;
  let now = T - 60_000; const repository = new OutreachRepository(path.join(root, "q"), () => now), calls: OutreachMessage[] = [];
  const readiness: OutreachReadiness = { enabled: true, providerUseAllowed: true, from: "Sender <s@test-only.invalid>", origin: "https://n0ro.com", postalAddress: "Test only street 1, 00000 Nowhere", senderVerified: true, spf: true, dkim: true, dmarc: true, unsubscribeReady: true, suppressionReady: true, durable: true, checkedAt: "", blockers: [], replyDomain: null, openTracking: false, clickTracking: false };
  const service = new OutreachService(store, repository, async () => ({ ...readiness, checkedAt: new Date(now).toISOString() }), async m => { calls.push(m); return { ok: true, messageId: "never" }; }, () => now);
  await repository.transaction(account.id, async s => { s.messages.push({ ...message("m1", "DRAFT", c.id), accountId: account.id }, { ...message("m2", "DRAFT", c.id), accountId: account.id, contactId: "p2" }); });
  const approval = await service.approve(account.id, c.id, ["m1"], true);
  await service.queue(account.id, c.id, approval.id, new Date(now).toISOString());
  now = T;
  await assert.rejects(service.approve(account.id, c.id, ["m2"], true), /contact_expired_refresh_required/);
  assert.deepEqual(await service.runOne(account.id), { ok: true, sent: false }, "the queued message was withdrawn, nothing is sent");
  assert.equal(calls.length, 0);
  const after = await repository.read(account.id);
  assert.deepEqual([after.messages[0].status, after.approvals.length], ["DRAFT", 0]);
});

it("sweep: purges every account, survives a busy lease and an unreadable file, and records failures without addresses", async () => {
  let now = T - 1; const repository = new OutreachRepository(path.join(root, "outreach"), () => now);
  for (const a of ["acct-a", "acct-b", "acct-busy"]) await repository.transaction(a, async s => { Object.assign(s, state()); });
  const busy = path.join(root, "outreach", createHash("sha256").update("acct-busy").digest("hex") + ".json");
  await mkdir(busy + ".lock");
  await writeFile(path.join(root, "outreach", "f".repeat(64) + ".json"), "{not json");
  now = T;
  const report = await sweepContactRetention(repository);
  assert.deepEqual([report.files, report.changed, report.leadsPurged, report.messagesRedacted, report.failures.map(f => f.error).sort()], [4, 2, 2, 6, ["outreach_busy", "unreadable_state"]]);
  assert.ok(!JSON.stringify(report).includes("@"));
  const status = JSON.parse(await readFile(path.join(root, "retention", "last-sweep.json"), "utf8"));
  assert.equal(status.changed, 2);
  assert.equal((await repository.read("acct-busy")).messages[0].recipient, "", "read-time enforcement still covers the account the sweep could not lock");
  const second = await sweepContactRetention(repository);
  assert.equal(second.changed, 0, "idempotent");
});

it("periodic sweeper starts once, never under tests, and is disabled by 0", async () => {
  assert.equal(startContactRetentionSweeper({ NODE_TEST_CONTEXT: "1" } as NodeJS.ProcessEnv), false);
  assert.equal(startContactRetentionSweeper({ NORO_CONTACT_RETENTION_SWEEP_MS: "0" } as NodeJS.ProcessEnv), false);
  let runs = 0; const run = async () => { runs++; return { startedAt: "", finishedAt: "", files: 0, changed: 0, leadsPurged: 0, messagesRedacted: 0, approvalsRevoked: 0, copiesScrubbed: 0, failures: [] }; };
  assert.equal(startContactRetentionSweeper({ NORO_CONTACT_RETENTION_SWEEP_MS: "60000" } as NodeJS.ProcessEnv, run), true);
  assert.equal(startContactRetentionSweeper({ NORO_CONTACT_RETENTION_SWEEP_MS: "60000" } as NodeJS.ProcessEnv, run), false, "one sweeper per process");
  await new Promise(r => setTimeout(r, 10)); assert.equal(runs, 1, "first sweep runs at start");
  const g = globalThis as typeof globalThis & { __noroRetentionSweeper?: NodeJS.Timeout }; clearInterval(g.__noroRetentionSweeper); delete g.__noroRetentionSweeper;
});
