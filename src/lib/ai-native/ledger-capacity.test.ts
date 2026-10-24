import assert from 'node:assert/strict';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { CASE_LEDGER_SEGMENT_BYTES, CASE_LEDGER_TOTAL_BYTES, CaseLedger, digest, ledgerAppendPlan } from './ledger';
import { MissionError, type Actor, type TwinInput } from './contracts';
import { MissionDirector } from './director';
import { createSkillRunner } from './skills';

const owner: Actor = { tenantId: `capacity-${randomUUID()}`, role: 'OWNER' };
const twin: TwinInput = {
  company: 'Capacity fixture', offer: 'Local test only', targetMarket: 'UK', objectives: ['Check storage'],
  constraints: ['No external actions'], capabilities: ['shopify.read'], facts: [],
};

test('32 MB segment boundary rolls to the next journal file only when the append exceeds it', () => {
  const limit = CASE_LEDGER_SEGMENT_BYTES;
  assert.equal(limit, 32_000_000);
  assert.deepEqual(ledgerAppendPlan({ segmentBytes: limit - 100, totalBytes: limit - 100, recordBytes: 100 }), { rotate: false });
  assert.deepEqual(ledgerAppendPlan({ segmentBytes: limit - 99, totalBytes: limit - 99, recordBytes: 100 }), { rotate: true });
  assert.throws(() => ledgerAppendPlan({ segmentBytes: 0, totalBytes: 0, recordBytes: limit + 1 }), /ledger_capacity/);
});

test('512 MB retained journal cap allows an exact-fit append and refuses the next byte', () => {
  const limit = CASE_LEDGER_TOTAL_BYTES;
  assert.equal(limit, 512_000_000);
  assert.doesNotThrow(() => ledgerAppendPlan({ segmentBytes: 0, totalBytes: limit - 100, recordBytes: 100 }));
  assert.throws(() => ledgerAppendPlan({ segmentBytes: 0, totalBytes: limit - 99, recordBytes: 100 }), /ledger_capacity/);
});

test('journal rollover persists ordered records and reconstructs across segments', async () => {
  const ledgerRoot = `/private/tmp/noro-ai-native/tests/${randomUUID()}`;
  // Keep test artifacts inside the ledger's required local-only root.
  await mkdir(ledgerRoot, { recursive: true });
  const ledger = new CaseLedger(ledgerRoot, 1600, { maximumTotalBytes: 10_000 });
  try {
    await ledger.saveTwin(owner, twin, 0);
    for (let index = 0; index < 3; index++) {
      await ledger.mutate(owner, `SEGMENT_FIXTURE_${index}`, null, 'x'.repeat(900), () => null);
    }
    const tenantDir = join(ledgerRoot, digest(owner.tenantId));
    const names = (await readdir(tenantDir)).filter(name => name.endsWith('.jsonl')).sort();
    assert.deepEqual(names, ['cases-000001.jsonl', 'cases-000002.jsonl', 'cases-000003.jsonl', 'cases.jsonl']);
    for (const name of names) assert.ok((await stat(join(tenantDir, name))).size <= 1600);
    const rebuilt = new CaseLedger(ledgerRoot, 1600, { maximumTotalBytes: 10_000 });
    const state = await rebuilt.read(owner);
    assert.deepEqual(state.events.map(event => event.type), ['TWIN_UPDATED', 'SEGMENT_FIXTURE_0', 'SEGMENT_FIXTURE_1', 'SEGMENT_FIXTURE_2']);
  } finally {
    await rm(ledgerRoot, { recursive: true, force: true });
  }
});

test('capacity refusal preserves the last durable state across a fresh ledger instance', async () => {
  const ledgerRoot = `/private/tmp/noro-ai-native/tests/${randomUUID()}`;
  await mkdir(ledgerRoot, { recursive: true });
  const ledger = new CaseLedger(ledgerRoot, 1600, { maximumTotalBytes: 3500 });
  try {
    await ledger.saveTwin(owner, twin, 0);
    let accepted = 0;
    let refusal: unknown;
    for (; accepted < 20; accepted++) {
      try {
        await ledger.mutate(owner, `CAPACITY_FIXTURE_${accepted}`, null, 'bounded fixture', () => null);
      } catch (error) {
        refusal = error;
        break;
      }
    }
    assert.ok(refusal instanceof MissionError);
    assert.equal(refusal.code, 'ledger_capacity');
    assert.equal(refusal.status, 503);

    const expectedTypes = ['TWIN_UPDATED', ...Array.from({ length: accepted }, (_, index) => `CAPACITY_FIXTURE_${index}`)];
    const recovered = await new CaseLedger(ledgerRoot, 1600, { maximumTotalBytes: 3500 }).read(owner);
    assert.deepEqual(recovered.events.map(event => event.type), expectedTypes);
    assert.deepEqual((await ledger.read(owner)).events.map(event => event.type), expectedTypes);
  } finally {
    await rm(ledgerRoot, { recursive: true, force: true });
  }
});

test('duplicate mission execution remains single-action after journal rollover and reload', async () => {
  const ledgerRoot = `/private/tmp/noro-ai-native/tests/${randomUUID()}`;
  await mkdir(ledgerRoot, { recursive: true });
  const ledger = new CaseLedger(ledgerRoot, 12_000, { maximumTotalBytes: 60_000 });
  const runner = createSkillRunner(async () => ({
    summary: 'Fixture contains no source-backed candidates.', evidence: [], candidates: [], limitations: ['Fixture only'],
    method: 'DETERMINISTIC', billedExternalCostCents: 0, blocker: 'No tenant-owned evidence',
  }));
  const director = new MissionDirector(ledger, runner);
  try {
    await ledger.saveTwin(owner, twin, 0);
    const mission = await director.create(owner, {
      objective: 'Check local journal idempotency', successCriteria: ['No repeated action'], horizonDays: 7,
      budgetCents: 0, maxActions: 5, deliverables: ['Local result'],
    });
    let current = await director.plan(owner, mission.id, mission.revision);
    current = await director.requestApproval(owner, mission.id, current.revision);
    current = await director.decide(owner, mission.id, current.revision, current.decisions.at(-1)!.id, true, 'Local fixture approval');
    const outcomes = await Promise.allSettled([
      director.execute(owner, mission.id, current.revision),
      director.execute(owner, mission.id, current.revision),
    ]);
    assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1);

    const tenantDir = join(ledgerRoot, digest(owner.tenantId));
    const names = (await readdir(tenantDir)).filter(name => name.endsWith('.jsonl'));
    assert.ok(names.length > 1, 'fixture should cross a physical segment boundary');
    const recovered = await new CaseLedger(ledgerRoot, 12_000, { maximumTotalBytes: 60_000 }).get(owner, mission.id);
    assert.equal(recovered.actions, 1);
    assert.equal(recovered.steps[0].attempts, 1);
  } finally {
    await rm(ledgerRoot, { recursive: true, force: true });
  }
});
