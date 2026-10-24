import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, open, unlink } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { CaseLedger, lockAbandoned } from "./ledger";
import { assertMissionRuntime, assertStorageHeadroom, missionMode, originAllowed, PRODUCTION_LEDGER_ROOT } from "./runtime";
import { MissionError } from "./contracts";

const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const rootFor = () => `/private/tmp/noro-ai-native/tests/${randomUUID()}`;

test("missionMode gates LOCAL and PRODUCTION separately", () => {
  assert.equal(missionMode({ NORO_AI_NATIVE_LOCAL: "1" }), "LOCAL");
  assert.equal(missionMode({ NORO_AI_NATIVE_LOCAL: "1", FLY_APP_NAME: "n0ro" }), null);
  assert.equal(missionMode({ NORO_MISSIONS_ENABLED: "1", FLY_APP_NAME: "n0ro", NORO_DATA_ROOT: "/data" }), "PRODUCTION");
  assert.equal(missionMode({ NORO_MISSIONS_ENABLED: "1", FLY_APP_NAME: "n0ro" }), null);
  assert.equal(missionMode({}), null);
  assert.throws(() => assertMissionRuntime({}), (e: MissionError) => e.code === "missions_disabled");
});

test("ledger root allowlist accepts /data/ai-native and local tmp only", async () => {
  const local = rootFor();
  await mkdir(local, { recursive: true });
  assert.ok(new CaseLedger(local));
  assert.throws(() => new CaseLedger("/tmp/evil"), (e: MissionError) => e.code === "local_ledger_required");
  assert.equal(PRODUCTION_LEDGER_ROOT, "/data/ai-native");
});

test("originAllowed requires same-origin browser posts", () => {
  assert.equal(originAllowed("LOCAL", new Headers({ host: "127.0.0.1:3252", origin: "http://127.0.0.1:3252" })), true);
  assert.equal(originAllowed("LOCAL", new Headers({ host: "127.0.0.1:3252", origin: "https://evil.example" })), false);
  assert.equal(originAllowed("PRODUCTION", new Headers({ host: "n0ro.com", origin: "https://n0ro.com", "sec-fetch-site": "same-origin" })), true);
  assert.equal(originAllowed("PRODUCTION", new Headers({ host: "n0ro.com", origin: "https://evil.example" })), false);
});

test("storage_low fails closed when free space is below the production headroom", async () => {
  await assert.rejects(() => assertStorageHeadroom("/data/ai-native", 1_000_000_000, async () => ({ bavail: 10, bsize: 1024 } as never)), (e: MissionError) => e.code === "storage_low");
  await assertStorageHeadroom("/data/ai-native", 1_000, async () => ({ bavail: 10, bsize: 1024 } as never));
});

test("lockAbandoned matrix: same pid different boot, dead foreign pid, live foreign pid, unparseable", () => {
  assert.equal(lockAbandoned("123:old-boot", { pid: 123, boot: "new-boot" }), true);
  assert.equal(lockAbandoned("123:same", { pid: 123, boot: "same" }), false);
  assert.equal(lockAbandoned("999:x", { pid: 1, boot: "b" }, () => false), true);
  assert.equal(lockAbandoned("999:x", { pid: 1, boot: "b" }, () => true), false);
  assert.equal(lockAbandoned("not-a-lock", { pid: 1, boot: "b" }), false);
});

test("stale lock from a crashed process is reclaimed; torn journal tail stays fail-closed", async () => {
  const root = rootFor();
  await mkdir(root, { recursive: true });
  const actor = { tenantId: "acct_fixture_tenant_a", role: "OWNER" as const };
  const ledger = new CaseLedger(root);
  await ledger.saveTwin(actor, { company: "Fixture Co", offer: "offer", targetMarket: "UK", objectives: ["o"], constraints: [], capabilities: ["shopify.read"], facts: [] }, 0);
  const dir = join(root, digest(actor.tenantId));
  await writeFile(join(dir, "mutation.lock"), "2147483646:dead-boot");
  const recovered = new CaseLedger(root);
  assert.equal((await recovered.twin(actor))?.company, "Fixture Co");
  // Acknowledged mutate after reclaim proves the abandoned lock was cleared.
  await recovered.saveTwin(actor, { company: "Fixture Co", offer: "offer-2", targetMarket: "UK", objectives: ["o"], constraints: [], capabilities: ["shopify.read"], facts: [] }, 1);
  // Torn tail remains fail-closed (cannot distinguish truncation from a torn append).
  const cases = join(dir, "cases.jsonl");
  const fh = await open(cases, "a");
  await fh.writeFile('{"torn":true');
  await fh.close();
  await assert.rejects(() => new CaseLedger(root).read(actor), (e: MissionError) => e.code === "ledger_corrupt");
});

test("live foreign lock fails busy; tenants are isolated", async () => {
  const root = rootFor();
  await mkdir(root, { recursive: true });
  const a = { tenantId: "acct_tenant_aaaa", role: "OWNER" as const };
  const b = { tenantId: "acct_tenant_bbbb", role: "OWNER" as const };
  const ledger = new CaseLedger(root);
  await ledger.saveTwin(a, { company: "A", offer: "oa", targetMarket: "UK", objectives: ["o"], constraints: [], capabilities: ["shopify.read"], facts: [] }, 0);
  await ledger.saveTwin(b, { company: "B", offer: "ob", targetMarket: "UK", objectives: ["o"], constraints: [], capabilities: ["shopify.read"], facts: [] }, 0);
  assert.equal((await ledger.twin(a))?.company, "A");
  assert.equal((await ledger.twin(b))?.company, "B");
  const dir = join(root, digest(a.tenantId));
  const holder = spawn("sleep", ["30"], { stdio: "ignore" });
  try {
    await writeFile(join(dir, "mutation.lock"), `${holder.pid}:foreign`);
    await assert.rejects(() => ledger.saveTwin(a, null, 1), (e: MissionError) => e.code === "ledger_busy");
  } finally {
    holder.kill("SIGKILL");
    await unlink(join(dir, "mutation.lock")).catch(() => undefined);
  }
});
