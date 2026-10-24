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
import { ingestWikidataPeople } from '../noro-data/leads/phase3/wikidata-people';
import { createLeadDraft } from '../noro-data/leads/phase3/draft';
import { icpDigest, transitionIcp } from '../noro-data/leads/phase3/icp-lifecycle';
import { saveIcp } from '../noro-data/leads/icp';
import { OutreachRepository } from '../noro-data/outreach/repository';
import { createMemoryStore } from '../noro-data/store';
import { seedDraftPathFixture } from './draft-path-fixture';

// TEST ONLY: Wikidata-shaped responses with QIDs above the live Wikidata range; no network.
const item = (id: string) => ({ mainsnak: { datavalue: { value: { id } } }, rank: 'normal' });
function fakeWikidata(orgs: Record<string, { domain: string; ceo: string }>, names: Record<string, string>) {
  return async (url: string) => {
    const u = new URL(url), json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (u.hostname === 'query.wikidata.org') {
      const q = u.searchParams.get('query') ?? '';
      return json({ results: { bindings: Object.entries(orgs).filter(([, o]) => q.includes(`<https://${o.domain}>`)).map(([id]) => ({ item: { value: `http://www.wikidata.org/entity/${id}` } })) } });
    }
    const ids = (u.searchParams.get('ids') ?? '').split('|'), props = u.searchParams.get('props');
    if (props === 'labels|claims') { const o = orgs[ids[0]]; return json({ entities: { [ids[0]]: { claims: { P31: [item('Q4830453')], P856: [{ mainsnak: { datavalue: { value: `https://${o.domain}/` } }, rank: 'normal' }], P169: [item(o.ceo)] } } } }); }
    if (props === 'claims') return json({ entities: Object.fromEntries(ids.map(id => [id, { claims: { P31: [item('Q5')] } }])) });
    return json({ entities: { [ids[0]]: { labels: { en: { language: 'en', value: names[ids[0]] } } } } });
  };
}

test('TEST-ONLY Postgres: Wikidata decision maker reaches PERSON_FOUND and still stops before email, verification and draft', { skip: !testDatabaseUrl }, async () => {
  const db = localTestDatabase(), run = randomUUID().slice(0, 8), account = `ai-native-people-test-only-${run}`, foreign = `ai-native-people-test-only-other-${run}`;
  const personId = 'person:wikidata:Q9990100002';
  let companies: string[] = [];
  try {
    const [eligible, quiet] = await seedDraftPathFixture(db, account, `people-test-only-${run}`);
    companies = [eligible.companyId, quiet.companyId];
    const repository = new OutreachRepository(await mkdtemp(join(tmpdir(), 'noro-ai-native-people-pg-')));
    const source = new DatabaseCompanySource(db, repository), pipeline = new LeadPipeline(repository, source, new OwnedPublicPeopleProvider(db));
    const fetchImpl = fakeWikidata({ Q9990100001: { domain: eligible.domain, ceo: 'Q9990100002' }, Q9990100011: { domain: quiet.domain, ceo: 'Q9990100002' } }, { Q9990100002: 'Test Only Chief' });

    const before = await pipeline.research(account, eligible.companyId, []);
    assert.deepEqual(before.leads.map(l => [l.status, l.blockers]), [['COMPANY_ONLY', ['NO_EVIDENCED_DECISION_MAKER']]]);

    const dry = await ingestWikidataPeople(db, source, account, eligible.companyId, { fetchImpl, write: false });
    assert.deepEqual([dry.status, dry.written, dry.people.map(p => p.personId)], ['FOUND', false, [personId]]);
    assert.equal(await db.noroDataEntity.findUnique({ where: { id: personId } }), null);

    assert.deepEqual(await ingestWikidataPeople(db, source, foreign, eligible.companyId, { fetchImpl, write: true }).then(r => [r.status, r.reason, r.written]), ['BLOCKED', 'company_not_found', false]);

    const written = await ingestWikidataPeople(db, source, account, eligible.companyId, { fetchImpl, write: true });
    assert.deepEqual([written.status, written.written, written.wikidataId, written.people.map(p => [p.personId, p.role])], ['FOUND', true, 'Q9990100001', [[personId, 'CEO']]]);
    const person = await db.noroDataEntity.findUnique({ where: { id: personId } });
    const attributes = JSON.parse(person!.attributes);
    assert.deepEqual([person!.source, person!.storagePolicy, attributes.companyId, attributes.guessed, attributes.accountId], ['wikidata', 'reusable_attributed', eligible.companyId, false, undefined]);
    assert.ok(!('claims' in JSON.parse(attributes.rawBody).entities.Q9990100002), 'person record keeps only the label');

    const after = await pipeline.research(account, eligible.companyId, []);
    assert.equal(after.eligibility, 'ELIGIBLE');
    assert.deepEqual(after.leads.map(l => [l.personName, l.personTitle, l.status, l.email, l.blockers]), [['Test Only Chief', 'CEO (as recorded by Wikidata)', 'PERSON_FOUND', null, ['PERMITTED_CONTACT_UNAVAILABLE']]]);
    assert.ok(after.leads[0].personEvidenceIds.length >= 4);
    assert.equal((await source.load(account, eligible.companyId))?.identityAuditValid, true, 'Wikidata attributes do not disturb the identity audit');

    const store = createMemoryStore(), list = await store.createSavedList(account, 'TEST ONLY', 'leads');
    await store.addSavedListItem(account, list.id, { kind: 'company', entityId: eligible.companyId, payload: { companyId: eligible.companyId } });
    const icp = await saveIcp(store, account, { name: 'TEST ONLY ICP' });
    await transitionIcp(repository, account, icp, 'APPROVED', { expectedHash: icpDigest(icp), actor: 'test-only:operator', confirm: true });
    const campaign = { id: 'test-only:campaign', accountId: account, listId: list.id, steps: [], status: 'DRAFT', name: 'TEST ONLY', timezone: 'UTC', sendWindow: '09:00-17:00' };
    const backend = { getAccount: async () => ({ id: account, killSwitch: false }), isKilled: async () => false, getIdempotentResponse: async () => ({ campaigns: [campaign] }), listSavedLists: (a: string, p: 'leads') => store.listSavedLists(a, p) } as unknown as Parameters<typeof createLeadDraft>[0];
    await assert.rejects(createLeadDraft(backend, repository, source, account, after.leads[0].leadId, campaign.id, icp, 'test-only:person-draft'), /real_outreach_ready_lead_required/);
    assert.equal((await repository.read(account)).messages.length, 0);

    await ingestWikidataPeople(db, source, account, eligible.companyId, { fetchImpl, write: true });
    assert.equal(await db.noroDataEntity.count({ where: { id: personId } }), 1);
    assert.equal((await pipeline.research(account, eligible.companyId, [])).leads.length, 1);

    const conflict = await ingestWikidataPeople(db, source, account, quiet.companyId, { fetchImpl, write: true });
    assert.deepEqual([conflict.people, conflict.skipped], [[], [{ qid: 'Q9990100002', reason: 'person_linked_to_other_record' }]]);
    assert.equal(JSON.parse((await db.noroDataEntity.findUnique({ where: { id: personId } }))!.attributes).companyId, eligible.companyId);
  } finally {
    await db.noroDataEntity.deleteMany({ where: { id: personId } });
    for (const id of companies) {
      const row = await db.noroDataEntity.findUnique({ where: { id } });
      if (row) await db.noroDataEntity.update({ where: { id }, data: { attributes: JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(row.attributes)).filter(([k]) => !k.startsWith('wikidata')))) } });
    }
    await db.$disconnect();
  }
});
