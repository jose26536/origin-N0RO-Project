import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localTestDatabase, testDatabaseUrl } from '../noro-data/commerce/test-database';
import { SOURCE_LICENSES } from '../noro-data/licensing';
import { DatabaseCompanySource } from '../noro-data/leads/phase3/company';
import { LeadPipeline } from '../noro-data/leads/phase3/pipeline';
import { OwnedPublicPeopleProvider } from '../noro-data/leads/phase3/owned-people';
import { ingestWikidataPeople } from '../noro-data/leads/phase3/wikidata-people';
import { HunterEmailProvider, HunterEmailVerificationProvider, type HunterBudget } from '../noro-data/leads/phase3/hunter';
import { createLeadDraft } from '../noro-data/leads/phase3/draft';
import { icpDigest, transitionIcp } from '../noro-data/leads/phase3/icp-lifecycle';
import { saveIcp } from '../noro-data/leads/icp';
import { OutreachRepository } from '../noro-data/outreach/repository';
import { createMemoryStore } from '../noro-data/store';
import { seedDraftPathFixture } from './draft-path-fixture';

// TEST ONLY: Wikidata and Hunter are faked (no network); Hunter terms are recorded only for this test and restored.
const item = (id: string) => ({ mainsnak: { datavalue: { value: { id } } }, rank: 'normal' });
const wikidata = (qid: string, domain: string, ceo: string, name: string) => async (url: string) => {
  const u = new URL(url), json = (body: unknown) => new Response(JSON.stringify(body));
  if (u.hostname === 'query.wikidata.org') return json({ results: { bindings: (u.searchParams.get('query') ?? '').includes(`<https://${domain}>`) ? [{ item: { value: `http://www.wikidata.org/entity/${qid}` } }] : [] } });
  const props = u.searchParams.get('props');
  if (props === 'labels|claims') return json({ entities: { [qid]: { claims: { P31: [item('Q4830453')], P856: [{ mainsnak: { datavalue: { value: `https://${domain}/` } }, rank: 'normal' }], P169: [item(ceo)] } } } });
  if (props === 'claims') return json({ entities: { [ceo]: { claims: { P31: [item('Q5')] } } } });
  return json({ entities: { [ceo]: { labels: { en: { language: 'en', value: name } } } } });
};
const hunter = (email: string, calls: string[]) => async (url: string) => {
  calls.push(new URL(url).pathname);
  if (url.includes('/email-finder/found')) return new Response(JSON.stringify({ data: { email, source_type: 'found', sources: [{ uri: `https://${email.split('@')[1]}/pages/contact`, still_on_page: true }] } }));
  return new Response(JSON.stringify({ data: { email, status: 'valid', smtp_check: true, accept_all: false, verification: { date: new Date().toISOString().slice(0, 10) } } }));
};

test('TEST-ONLY Postgres: audited identity + active signal + Wikidata CEO + Hunter-verified contact reaches one persisted DRAFT, and expiry removes the contact', { skip: !testDatabaseUrl }, async () => {
  const db = localTestDatabase(), run = randomUUID().slice(0, 8), account = `ai-native-hunter-test-only-${run}`, foreign = `ai-native-hunter-test-only-other-${run}`;
  const personId = 'person:wikidata:Q9990300002', original = SOURCE_LICENSES.hunter;
  let companyId = '';
  SOURCE_LICENSES.hunter = { ...original, storagePermitted: true, cachingPermitted: true, permittedTtlSeconds: 7 * 86_400, legal: 'CLEARED WITH CONDITIONS' };
  try {
    const [eligible] = await seedDraftPathFixture(db, account, `hunter-test-only-${run}`);
    companyId = eligible.companyId;
    const repository = new OutreachRepository(await mkdtemp(join(tmpdir(), 'noro-ai-native-hunter-pg-')));
    const source = new DatabaseCompanySource(db, repository);
    assert.equal((await ingestWikidataPeople(db, source, account, companyId, { fetchImpl: wikidata('Q9990300001', eligible.domain, 'Q9990300002', 'Test Only Chief'), write: true })).status, 'FOUND');

    const calls: string[] = [], reserved: string[] = [], budget: HunterBudget = { reserve: async kind => { reserved.push(kind); } };
    const options = { apiKey: 'test-only-key', budget, fetchImpl: hunter(`chief@${eligible.domain}`, calls) };
    const pipeline = new LeadPipeline(repository, source, new OwnedPublicPeopleProvider(db), new HunterEmailProvider(options), new HunterEmailVerificationProvider(options));

    const store = createMemoryStore(), list = await store.createSavedList(account, 'TEST ONLY', 'leads');
    await store.addSavedListItem(account, list.id, { kind: 'company', entityId: companyId, payload: { companyId } });
    const icp = await saveIcp(store, account, { name: 'TEST ONLY ICP' });
    await transitionIcp(repository, account, icp, 'APPROVED', { expectedHash: icpDigest(icp), actor: 'test-only:operator', confirm: true });
    const approval = (await repository.read(account)).phase3!.icps.find(i => i.icpId === icp.id);

    const researched = await pipeline.research(account, companyId, [], approval, icpDigest(icp), icp);
    assert.equal(researched.eligibility, 'ELIGIBLE');
    assert.deepEqual([researched.emailProvider, researched.verificationProvider], ['REAL', 'REAL']);
    const lead = researched.leads[0];
    assert.deepEqual([lead.status, lead.email, lead.emailVerificationStatus, lead.blockers], ['OUTREACH_READY', `chief@${eligible.domain}`, 'VERIFIED', []]);
    assert.deepEqual([lead.contactProvenance?.email.storagePolicy, lead.contactProvenance?.email.state, lead.contactProvenance?.verification.verificationMethod], ['ttl_cache_noro_owned', 'PUBLICLY_EVIDENCED', 'HUNTER_EMAIL_VERIFIER_SMTP']);
    assert.deepEqual([calls, reserved], [['/v2/email-finder/found', '/v2/email-verifier'], ['email-finder', 'email-verifier']]);
    const saved = (await repository.read(account)).phase3!.leads.find(l => l.leadId === lead.leadId);
    assert.equal(saved?.email, lead.email, 'account-scoped contact is persisted in the buying account only');

    const campaign = { id: 'test-only:campaign', accountId: account, listId: list.id, steps: [], status: 'DRAFT', name: 'TEST ONLY', timezone: 'UTC', sendWindow: '09:00-17:00' };
    const backend = { getAccount: async (id: string) => ({ id, killSwitch: false }), isKilled: async () => false, getIdempotentResponse: async () => ({ campaigns: [campaign] }), listSavedLists: (a: string, p: 'leads') => store.listSavedLists(a, p) } as unknown as Parameters<typeof createLeadDraft>[0];
    const draft = await createLeadDraft(backend, repository, source, account, lead.leadId, campaign.id, icp, 'test-only:hunter-draft');
    assert.deepEqual([draft.status, draft.recipient, draft.scheduledAt, draft.providerId, draft.sentAt, draft.personalizationStatus], ['DRAFT', lead.email, null, null, null, 'EVIDENCE_BACKED']);
    assert.ok(draft.body.length > 0, 'body is the prepared signal facts');
    assert.equal((await createLeadDraft(backend, repository, source, account, lead.leadId, campaign.id, icp, 'test-only:hunter-draft')).id, draft.id, 'retry returns the same draft');
    const state = await repository.read(account);
    assert.deepEqual([state.messages.length, state.events.map(e => e.kind)], [1, ['OUTREACH_DRAFT_CREATED']]);

    assert.equal((await repository.read(foreign)).phase3?.leads.length ?? 0, 0);
    await assert.rejects(createLeadDraft(backend, repository, source, foreign, lead.leadId, campaign.id, icp, 'test-only:foreign'), /real_outreach_ready_lead_required|owned_campaign/);

    const later = Date.now() + 8 * 86_400_000, realNow = Date.now;
    Date.now = () => later;
    try {
      await assert.rejects(createLeadDraft(backend, repository, source, account, lead.leadId, campaign.id, icp, 'test-only:after-expiry'), /current_identity_contact_signal_icp_gate_failed|stale_signal/);
      await repository.transaction(account, async s => { const { purgeExpiredContacts } = await import('../noro-data/leads/phase3/pipeline'); purgeExpiredContacts(s); });
    } finally { Date.now = realNow; }
    const purged = (await repository.read(account)).phase3!.leads.find(l => l.leadId === lead.leadId)!;
    assert.deepEqual([purged.email, purged.status, purged.contactProvenance, purged.blockers.includes('CONTACT_CACHE_EXPIRED')], [null, 'PERSON_FOUND', undefined, true]);
    const expiredDraft = (await repository.read(account)).messages.find(m => m.id === draft.id)!;
    assert.deepEqual([expiredDraft.recipient, expiredDraft.target.email, expiredDraft.status, Boolean(expiredDraft.contactExpiredAt)], ['', '', 'DRAFT', true], 'the persisted draft loses its contact copy too');
    assert.ok(!JSON.stringify({ ...(await repository.read(account)), suppressions: [] }).includes(lead.email!), 'no copy of the expired address remains');
  } finally {
    SOURCE_LICENSES.hunter = original;
    await db.noroDataEntity.deleteMany({ where: { id: personId } });
    if (companyId) { const row = await db.noroDataEntity.findUnique({ where: { id: companyId } }); if (row) await db.noroDataEntity.update({ where: { id: companyId }, data: { attributes: JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(row.attributes)).filter(([k]) => !k.startsWith('wikidata')))) } }); }
    await db.$disconnect();
  }
});
