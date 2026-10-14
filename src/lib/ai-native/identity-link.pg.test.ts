import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localTestDatabase, testDatabaseUrl } from '../noro-data/commerce/test-database';
import { CommerceRepository } from '../noro-data/commerce/repository';
import { persistCompanyResolution } from '../noro-data/commerce/intelligence/company-resolution';
import { extractLegalFacts } from '../noro-data/commerce/intelligence/legal-identity';
import type { Catalog, Evidence } from '../noro-data/commerce/types';
import { DatabaseCompanySource } from '../noro-data/leads/phase3/company';
import { LeadPipeline } from '../noro-data/leads/phase3/pipeline';
import { OwnedPublicPeopleProvider } from '../noro-data/leads/phase3/owned-people';
import { createLeadDraft } from '../noro-data/leads/phase3/draft';
import { saveIcp } from '../noro-data/leads/icp';
import { OutreachRepository } from '../noro-data/outreach/repository';
import { createMemoryStore } from '../noro-data/store';
import { createIdentityLinker, prismaIdentityReads } from './runtime';
import type { BusinessCase, Handoff } from './contracts';

const page = (domain: string, path: string, body: string): Evidence => ({ id: `${domain}${path}`, url: `https://${domain}${path}`, fetchedAt: new Date().toISOString(), sha256: createHash('sha256').update(body).digest('hex'), body, contentType: 'text/html' });
async function storefront(db: ReturnType<typeof localTestDatabase>, account: string, domain: string, name = 'TEST ONLY') {
  const e = page(domain, '', 'SYNTHETIC TEST ONLY');
  const c: Catalog = { domain, name, url: e.url, provider: 'TEST_ONLY', observedAt: e.fetchedAt, complete: true, completeness: 'COMPLETE', pageHash: e.sha256, evidence: [e], products: [] };
  return (await new CommerceRepository(db).ingest(account, c)).storeId;
}
async function resolve(db: ReturnType<typeof localTestDatabase>, account: string, storeId: string, docs: Evidence[]) { return persistCompanyResolution(db, account, storeId, docs.flatMap(extractLegalFacts), docs); }

test('TEST-ONLY Postgres: mission storefronts link only through audited Commerce identity and feed Leads research without drafts', { skip: !testDatabaseUrl }, async () => {
  const db = localTestDatabase(), run = randomUUID().slice(0, 8), account = `ai-native-link-test-only-${run}`, foreign = `ai-native-link-test-only-other-${run}`;
  const d = (k: string) => `${k}-${run}.test-only.example`;
  try {
    const resolvedStore = await storefront(db, account, d('resolved'));
    const resolution = await resolve(db, account, resolvedStore, ['/terms', '/privacy'].map(p => page(d('resolved'), p, `<h1>${p} TEST ONLY</h1>Operated by Linked Example Limited.`)));
    assert.equal(resolution.status, 'RESOLVED');
    const ambiguousStore = await storefront(db, account, d('ambiguous'));
    assert.equal((await resolve(db, account, ambiguousStore, [...['/terms', '/privacy'].map(p => page(d('ambiguous'), p, `<h1>${p}</h1>Operated by Alpha Example Limited.`)), ...['/contact', '/about'].map(p => page(d('ambiguous'), p, `<h1>${p}</h1>Operated by Beta Example Limited.`))])).status, 'AMBIGUOUS');
    const mirroredStore = await storefront(db, account, d('mirrored'));
    assert.equal((await resolve(db, account, mirroredStore, ['/terms', '/privacy'].map(p => page(d('mirrored'), p, 'Operated by Mirror Example Limited.')))).status, 'UNRESOLVED');
    await storefront(db, account, d('no-resolution'));
    await storefront(db, account, d('similar-name'), 'Linked Example Limited');

    const store = createMemoryStore(), list = await store.createSavedList(account, 'TEST ONLY mission list', 'leads'), missionId = randomUUID();
    const domains = ['resolved', 'ambiguous', 'mirrored', 'no-resolution', 'similar-name', 'missing'].map(d);
    for (const domain of domains) await store.addSavedListItem(account, list.id, { kind: 'company', entityId: `storefront:${domain}`, payload: { domain, missionId, evidence: [] } });
    const handoff: Handoff = { status: 'SAVED', digest: 'test-only', attempts: 1, requestedAt: '', listId: list.id, listName: list.name, entityIds: domains.map(x => `storefront:${x}`), verifiedAt: '', error: null };
    const c = { id: missionId, contract: {} } as unknown as BusinessCase;
    const repository = new OutreachRepository(await mkdtemp(join(tmpdir(), 'noro-ai-native-link-pg-')));
    const build = (client: typeof db, owner = account) => {
      const companies = new DatabaseCompanySource(client, repository), pipeline = new LeadPipeline(repository, companies, new OwnedPublicPeopleProvider(client));
      return createIdentityLinker(store, owner, async () => true, (_t, fn) => fn(), prismaIdentityReads(client), companies, async (tenantId, companyId) => {
        const r = await pipeline.research(tenantId, companyId, []);
        return { eligibility: r.eligibility, peopleProvider: r.peopleProvider, emailProvider: r.emailProvider, leads: r.leads.filter(l => l.reality === 'REAL').map(l => ({ leadId: l.leadId, status: l.status, blockers: l.blockers })) };
      });
    };

    const links = await build(db)(account, c, handoff);
    assert.deepEqual(links.map(l => [l.domain, l.status, l.reason]), [
      [d('resolved'), 'RESOLVED', 'audited_commerce_resolution'], [d('ambiguous'), 'AMBIGUOUS', 'conflicting_operator_declarations'],
      [d('mirrored'), 'UNRESOLVED', 'insufficient_corroboration'], [d('no-resolution'), 'UNRESOLVED', 'no_company_resolution'],
      [d('similar-name'), 'UNRESOLVED', 'no_company_resolution'], [d('missing'), 'UNRESOLVED', 'store_not_found']]);
    const [linked] = links;
    assert.equal(linked.companyId, resolution.companyId); assert.equal(linked.legalName, 'Linked Example Limited'); assert.equal(linked.identity, 'WEBSITE_CORROBORATED');
    assert.deepEqual(linked.storeIds, [resolvedStore]); assert.deepEqual(linked.identityEvidenceIds, resolution.evidenceIds);
    assert.deepEqual(linked.draftPath, { eligibility: 'NO_ACTIVE_SIGNAL', peopleProvider: 'REAL', emailProvider: 'BLOCKED', leads: [{ leadId: (linked.draftPath as { leads: { leadId: string }[] }).leads[0].leadId, status: 'BLOCKED', blockers: ['NO_ACTIVE_SIGNAL'] }] });
    const companyItems = () => store.listSavedLists(account, 'leads').then(ls => ls[0].items.filter(i => !i.entityId.startsWith('storefront:')));
    assert.deepEqual((await companyItems()).map(i => i.payload.companyId), [resolution.companyId]);

    // Restart: a fresh database client and linker re-derive the same links without new list records or leads.
    const restarted = localTestDatabase();
    try { assert.deepEqual((await build(restarted)(account, c, handoff)).map(l => [l.status, l.companyId]), links.map(l => [l.status, l.companyId])); } finally { await restarted.$disconnect(); }
    assert.equal((await companyItems()).length, 1);
    const state = await repository.read(account);
    assert.equal(state.phase3?.leads.length, 1); assert.equal(state.phase3?.leads[0].status, 'BLOCKED'); assert.equal(state.phase3?.leads[0].email, null);

    const icp = await saveIcp(store, account, { name: 'TEST ONLY ICP' }), campaign = { id: 'test-only:campaign', accountId: account, listId: list.id, steps: [], status: 'DRAFT', name: 'TEST ONLY', timezone: 'UTC', sendWindow: '09:00-17:00' };
    const backend = { getAccount: async () => ({ id: account, killSwitch: false }), isKilled: async () => false, getIdempotentResponse: async () => ({ campaigns: [campaign] }), listSavedLists: (a: string, p: 'leads') => store.listSavedLists(a, p) } as unknown as Parameters<typeof createLeadDraft>[0];
    await assert.rejects(createLeadDraft(backend, repository, new DatabaseCompanySource(db, repository), account, state.phase3!.leads[0].leadId, campaign.id, icp, 'test-only'), /real_outreach_ready_lead_required/);
    assert.equal((await repository.read(account)).messages.length, 0);

    assert.equal(await new DatabaseCompanySource(db, repository).load(foreign, resolution.companyId!), null);
    const foreignList = await store.createSavedList(foreign, 'TEST ONLY foreign list', 'leads');
    await store.addSavedListItem(foreign, foreignList.id, { kind: 'company', entityId: `storefront:${d('resolved')}`, payload: { domain: d('resolved'), missionId } });
    const foreignLinks = await build(db, foreign)(foreign, c, { ...handoff, listId: foreignList.id, entityIds: [`storefront:${d('resolved')}`] });
    assert.deepEqual(foreignLinks.map(l => [l.status, l.reason, l.companyId]), [['UNRESOLVED', 'store_not_found', null]]);
    await assert.rejects(build(db)(foreign, c, handoff), /tenant_denied/);
  } finally { await db.$disconnect(); }
});
