import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localTestDatabase, testDatabaseUrl } from '../noro-data/commerce/test-database';
import { DatabaseCompanySource } from '../noro-data/leads/phase3/company';
import { LeadPipeline } from '../noro-data/leads/phase3/pipeline';
import { OwnedPublicPeopleProvider } from '../noro-data/leads/phase3/owned-people';
import { FixtureEmailProvider, FixtureEmailVerificationProvider, FixturePeopleProvider } from '../noro-data/leads/phase3/providers';
import type { EmailCandidate, PersonCandidate } from '../noro-data/leads/phase3/types';
import { createLeadDraft } from '../noro-data/leads/phase3/draft';
import { icpDigest, transitionIcp } from '../noro-data/leads/phase3/icp-lifecycle';
import { saveIcp } from '../noro-data/leads/icp';
import { OutreachRepository } from '../noro-data/outreach/repository';
import { createMemoryStore } from '../noro-data/store';
import { createIdentityLinker, prismaIdentityReads } from './runtime';
import { seedDraftPathFixture } from './draft-path-fixture';
import type { BusinessCase, Handoff } from './contracts';

test('TEST-ONLY Postgres: eligible linked company reaches the draft gate and stops honestly without a real verified contact', { skip: !testDatabaseUrl }, async () => {
  const db = localTestDatabase(), run = randomUUID().slice(0, 8), account = `ai-native-draft-test-only-${run}`, foreign = `ai-native-draft-test-only-other-${run}`;
  try {
    const [eligible, quiet] = await seedDraftPathFixture(db, account, `draft-test-only-${run}`);
    assert.ok(eligible.signals > 0);

    const store = createMemoryStore(), list = await store.createSavedList(account, 'TEST ONLY mission list', 'leads'), missionId = randomUUID();
    for (const s of [eligible, quiet]) await store.addSavedListItem(account, list.id, { kind: 'company', entityId: `storefront:${s.domain}`, payload: { domain: s.domain, missionId, evidence: [] } });
    const handoff: Handoff = { status: 'SAVED', digest: 'test-only', attempts: 1, requestedAt: '', listId: list.id, listName: list.name, entityIds: [eligible, quiet].map(s => `storefront:${s.domain}`), verifiedAt: '', error: null };
    const c = { id: missionId, contract: {} } as unknown as BusinessCase;
    const repository = new OutreachRepository(await mkdtemp(join(tmpdir(), 'noro-ai-native-draft-pg-')));
    const companies = new DatabaseCompanySource(db, repository), pipeline = new LeadPipeline(repository, companies, new OwnedPublicPeopleProvider(db));
    const linker = (owner = account) => createIdentityLinker(store, owner, async () => true, (_t, fn) => fn(), prismaIdentityReads(db), companies, async (tenantId, companyId) => {
      const r = await pipeline.research(tenantId, companyId, []);
      return { eligibility: r.eligibility, peopleProvider: r.peopleProvider, emailProvider: r.emailProvider, verificationProvider: r.verificationProvider, leads: r.leads.filter(l => l.reality === 'REAL').map(l => ({ leadId: l.leadId, status: l.status, blockers: l.blockers })) };
    });

    const links = await linker()(account, c, handoff);
    assert.deepEqual(links.map(l => [l.status, l.companyId]), [['RESOLVED', eligible.companyId], ['RESOLVED', quiet.companyId]]);
    const [ready, noSignal] = links.map(l => l.draftPath as { eligibility: string; peopleProvider: string; emailProvider: string; verificationProvider: string; leads: { leadId: string; status: string; blockers: string[] }[] });
    assert.deepEqual([ready.eligibility, ready.peopleProvider, ready.emailProvider, ready.verificationProvider], ['ELIGIBLE', 'REAL', 'BLOCKED', 'BLOCKED']);
    assert.deepEqual(ready.leads.map(l => [l.status, l.blockers]), [['COMPANY_ONLY', ['NO_EVIDENCED_DECISION_MAKER']]]);
    assert.deepEqual([noSignal.eligibility, noSignal.leads.map(l => [l.status, l.blockers])], ['NO_ACTIVE_SIGNAL', [['BLOCKED', ['NO_ACTIVE_SIGNAL']]]]);
    const context = await companies.load(account, eligible.companyId);
    assert.ok(context?.identityAuditValid); assert.ok(context!.validSignalIds.length > 0);

    // A labelled fixture contact runs every contact gate but can never become a durable or draftable lead.
    const at = new Date().toISOString(), policy = { source: 'fixture', storagePolicy: 'reusable_attributed' as const, rightsConfirmed: true, customerUsePermitted: true, expiresAt: null, attribution: 'FIXTURE ONLY' };
    const person: PersonCandidate = { personId: 'fixture:draft-path-person', companyId: eligible.companyId, fullName: 'Fixture Person', title: 'Fixture Founder', seniority: 'Founder', roleCategory: 'Founder', profileUrl: null, source: 'fixture', sourceReference: 'fixture:source', retrievedAt: at, confidence: 1, storagePolicy: 'reusable_attributed', evidenceIds: ['fixture:person-evidence'], reality: 'FIXTURE_ONLY', policy };
    const email: EmailCandidate = { email: `founder@${eligible.domain}`, personId: person.personId, companyId: eligible.companyId, source: 'fixture', sourceReference: 'fixture:email-source', discoveredAt: at, storagePolicy: 'reusable_attributed', evidenceIds: ['fixture:email-evidence'], state: 'PUBLICLY_EVIDENCED', reality: 'FIXTURE_ONLY', policy };
    const fixture = await new LeadPipeline(repository, companies, new FixturePeopleProvider([person]), new FixtureEmailProvider([email]), new FixtureEmailVerificationProvider()).research(account, eligible.companyId, []);
    assert.equal(fixture.eligibility, 'ELIGIBLE');
    assert.deepEqual(fixture.leads.map(l => [l.status, l.reality, l.emailVerificationStatus, l.blockers]), [['CONTACT_FOUND', 'FIXTURE_ONLY', 'VERIFIED', ['REAL_ACCEPTABLE_VERIFICATION_REQUIRED', 'FIXTURE_ONLY_NOT_A_REAL_PROSPECT']]]);

    const state = await repository.read(account);
    assert.deepEqual(state.phase3?.leads.map(l => [l.companyId, l.status, l.email]).sort(), [[eligible.companyId, 'COMPANY_ONLY', null], [quiet.companyId, 'BLOCKED', null]].sort());

    const icp = await saveIcp(store, account, { name: 'TEST ONLY ICP' });
    await transitionIcp(repository, account, icp, 'APPROVED', { expectedHash: icpDigest(icp), actor: 'test-only:operator', confirm: true });
    const campaign = { id: 'test-only:campaign', accountId: account, listId: list.id, steps: [], status: 'DRAFT', name: 'TEST ONLY', timezone: 'UTC', sendWindow: '09:00-17:00' };
    const backend = { getAccount: async () => ({ id: account, killSwitch: false }), isKilled: async () => false, getIdempotentResponse: async () => ({ campaigns: [campaign] }), listSavedLists: (a: string, p: 'leads') => store.listSavedLists(a, p) } as unknown as Parameters<typeof createLeadDraft>[0];
    for (const leadId of [ready.leads[0].leadId, noSignal.leads[0].leadId, fixture.leads[0].leadId])
      await assert.rejects(createLeadDraft(backend, repository, companies, account, leadId, campaign.id, icp, `test-only:${leadId}`), /real_outreach_ready_lead_required/);
    assert.equal((await repository.read(account)).messages.length, 0);

    await linker()(account, c, handoff);
    assert.equal((await repository.read(account)).phase3?.leads.length, 2);
    assert.equal((await store.listSavedLists(account, 'leads'))[0].items.filter(i => !i.entityId.startsWith('storefront:')).length, 2);

    assert.equal(await companies.load(foreign, eligible.companyId), null);
    await assert.rejects(pipeline.research(foreign, eligible.companyId, []), /company_not_found/);
    await assert.rejects(linker()(foreign, c, handoff), /tenant_denied/);
  } finally { await db.$disconnect(); }
});
