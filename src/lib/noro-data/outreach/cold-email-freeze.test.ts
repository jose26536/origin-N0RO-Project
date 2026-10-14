import assert from "node:assert/strict";
import { afterEach, beforeEach, it, mock } from "node:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMemoryStore } from "../store";
import { createCampaign, sendCampaign } from "../gtm";
import { sendWithConfiguredProvider } from "../sender";
import { outreachReadiness } from "./readiness";
import { OutreachRepository } from "./repository";
import { COLD_EMAIL_DISPATCH_FROZEN, COLD_EMAIL_FROZEN_CODE } from "./freeze";
import { LeadPipeline } from "../leads/phase3/pipeline";
import { phase3Http } from "../leads/phase3/http";
import { SmartleadWriteAdapter } from "../leads/phase3/smartlead-write";
import type { OutreachReadiness } from "./types";

let root: string;
let fetchCalls = 0;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "noro-freeze-"));
  process.env.NORO_DATA_ROOT = root;
  process.env.NORO_DATA_STORE = "memory";
  fetchCalls = 0;
  mock.method(globalThis, "fetch", async () => { fetchCalls++; throw Error("REAL_NETWORK_FORBIDDEN_IN_TESTS"); });
});
afterEach(async () => {
  mock.restoreAll();
  delete process.env.NORO_DATA_ROOT;
  delete process.env.NORO_DATA_STORE;
  await rm(root, { recursive: true, force: true });
});

const ready = (): OutreachReadiness => ({ enabled: true, providerUseAllowed: true, from: "Fixture <sender@fixture.example>", origin: "https://n0ro.com", postalAddress: "Fixture business address, 123 Example Street", senderVerified: true, spf: true, dkim: true, dmarc: true, unsubscribeReady: true, suppressionReady: true, durable: true, checkedAt: new Date().toISOString(), blockers: [], replyDomain: "replies.fixture.example", openTracking: false, clickTracking: false });

it("freeze is compiled in, not configurable", () => {
  assert.equal(COLD_EMAIL_DISPATCH_FROZEN, true);
});

it("the only cold-send transport refuses even with production env, credentials and complete readiness", async () => {
  const env = { NODE_ENV: "production", NORO_OUTREACH_SEND_ENABLED: "true", RESEND_API_KEY: "fixture-not-a-real-secret", RESEND_FROM: "Fixture <sender@fixture.example>" } as NodeJS.ProcessEnv;
  const result = await sendWithConfiguredProvider({ to: "recipient@fixture.example", subject: "Fixture", body: "Fixture", outreachControl: { accountId: "fixture:a", campaignId: "fixture:c", messageId: "fixture:m", idempotencyKey: "fixture:k", unsubscribeUrl: "https://n0ro.com/unsubscribe/fixture", readiness: ready() } }, env);
  assert.equal(result.ok, false);
  if (!result.ok) { assert.match(result.error, /frozen/); assert.equal(result.accepted, false); assert.equal(result.retryable, false); }
  assert.equal(fetchCalls, 0);
});

it("readiness always reports the freeze as a blocker", async () => {
  const r = await outreachReadiness({ NORO_OUTREACH_SEND_ENABLED: "true" } as NodeJS.ProcessEnv);
  assert.ok(r.blockers.includes(COLD_EMAIL_FROZEN_CODE));
  assert.equal(r.providerUseAllowed, false);
});

it("legacy campaign send is refused", async () => {
  const store = createMemoryStore(), account = await store.createAccount("freeze@fixture.example");
  const campaign = await createCampaign(store, account.id, { name: "Fixture" });
  const result = await sendCampaign(store, account.id, campaign.id, { to: "recipient@fixture.example", subject: "Fixture", body: "Fixture" });
  assert.equal(result.ok, false);
  assert.equal(fetchCalls, 0);
});

it("Leads pipeline and MCP provider actions are blocked for entitled, fully scoped keys", async () => {
  const store = createMemoryStore(), account = await store.createAccount("freeze-mcp@fixture.example"), key = await store.issueKey(account.id, "fixture", ["*"]);
  const pipeline = new LeadPipeline(new OutreachRepository(path.join(root, "queue")), { load: async () => null });
  for (const action of ["smartlead_create", "smartlead_import", "smartlead_start", "smartlead_pause", "people", "email_verify"]) {
    const response = await phase3Http(new Request("https://n0ro.com/api/v1/noro-data/leads/pipeline", { method: "POST", headers: { Authorization: `Bearer ${key.plaintextOnce}`, "Content-Type": "application/json" }, body: JSON.stringify({ action, confirm: true }) }), { store, pipeline, entitled: async () => true });
    assert.equal(response.status, 403, action);
    assert.equal((await response.json()).data.status, "BLOCKED", action);
  }
  assert.equal(fetchCalls, 0);
});

it("Smartlead writer has no live transport", async () => {
  const adapter = new SmartleadWriteAdapter(new OutreachRepository(path.join(root, "queue")));
  assert.equal(adapter.reality, "BLOCKED");
  const command = { action: "start" as const, campaignId: "1" };
  await assert.rejects(adapter.execute("fixture:a", command, { digest: "", confirm: true, icpApproved: true, killSwitch: false, readiness: true }, "fixture:k"), /smartlead_real_writes_phase3_blocked/);
});

it("console campaign send and schedule actions stay disabled", async () => {
  const source = await readFile(path.join(process.cwd(), "src/app/api/noro-data/console/route.ts"), "utf8");
  assert.match(source, /if \(action === "gtm_send" \|\| action === "gtm_schedule"\) \{\s*return jsonError\("Outreach is off for this launch\.", 403, "outreach_disabled"\);/);
});

async function sources(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== "node_modules") out.push(...await sources(full)); }
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

it("no new email dispatch call site exists outside the reviewed transports", async () => {
  const files = [...await sources(path.join(process.cwd(), "src")), ...await sources(path.join(process.cwd(), "scripts"))];
  const relative = (f: string) => path.relative(process.cwd(), f);
  const sends: string[] = [], providerHosts: string[] = [];
  for (const file of files) {
    const text = await readFile(file, "utf8");
    if (/emails\.send\(|api\.resend\.com\/emails['"`]/.test(text)) sends.push(relative(file));
    if (/server\.smartlead\.ai|api\.instantly\.ai|api\.sendgrid\.com|api\.mailgun\.net|api\.postmarkapp\.com/.test(text)) providerHosts.push(relative(file));
  }
  // sender.ts is the frozen cold transport; test-delivery is operator-inbox-only; proposal mail is transactional.
  assert.deepEqual(sends.sort(), ["src/lib/noro-data/outreach/test-delivery.ts", "src/lib/noro-data/sender.ts", "src/lib/proposal/mail.ts"]);
  assert.deepEqual(providerHosts, ["src/lib/noro-data/outreach/smartlead.ts"]);
  const smartlead = await readFile(path.join(process.cwd(), "src/lib/noro-data/outreach/smartlead.ts"), "utf8");
  assert.deepEqual([...smartlead.matchAll(/method: *"([A-Z]+)"/g)].map(m => m[1]), ["GET"]);
});
