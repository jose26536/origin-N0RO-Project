/** Seed unmistakably synthetic, loopback-only acceptance inputs. No network. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL;
const expectedDirectory = process.env.NORO_LOCAL_TEST_DB_DATA_DIRECTORY;
let accountId = process.argv[2];
if (process.env.NORO_LOCAL_TEST_ACCOUNT_FILE) {
  if (process.env.NORO_LOCAL_TEST_ACCOUNT_FILE !== '/private/tmp/noro-master-loop-v4-db/acceptance-accounts.json') throw new Error('unapproved_account_file_path');
  accountId = JSON.parse(await readFile(process.env.NORO_LOCAL_TEST_ACCOUNT_FILE, 'utf8')).tenantA;
}
if (process.env.NORO_ALLOW_LOCAL_TEST_FIXTURE_SEED !== '1') throw new Error('explicit_local_fixture_seed_opt_in_required');
if (process.env.NODE_ENV === 'production' || process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID || process.env.K_SERVICE || process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT) throw new Error('hosted_environment_refused');
if (!databaseUrl || !expectedDirectory || !expectedDirectory.startsWith('/private/tmp/noro-master-loop-') || !/^acct_[a-f0-9]{16,32}$/.test(accountId ?? '')) throw new Error('verified_private_database_and_account_required');
const url = new URL(databaseUrl);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '55459' || url.pathname !== '/noro_execution') throw new Error('loopback_disposable_database_required');
const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
const sha = body => createHash('sha256').update(body).digest('hex');
const tag = 'N0RO_LOCAL_ACCEPTANCE_FIXTURE_ONLY';
const suffix = accountId.slice('acct_'.length);
const storeId = `store:noro-local-acceptance-fixture:${suffix}`;
const sourceUrl = 'https://noro-local-fixture.noro.invalid/evidence/storefront-v1.json';
const observedAt = new Date().toISOString();
const body = JSON.stringify({ classification: tag, note: 'Synthetic test input. Not a real company, prospect, storefront, or live-source result.', name: 'N0RO Labeled Fixture Storefront', domain: 'noro-fixture-store.noro.invalid', observedAt });
const hash = sha(body);
const evidenceId = `evidence:${tag.toLowerCase()}:${suffix}`;
const snapshotId = `snapshot:${tag.toLowerCase()}:${suffix}`;

try {
  const rows = await prisma.$queryRaw`SELECT current_database() AS db, inet_server_addr()::text AS address, inet_server_port() AS port, current_setting('data_directory') AS directory`;
  const db = rows[0];
  if (db.db !== 'noro_execution' || !db.address.startsWith('127.0.0.1/') || Number(db.port) !== 55459 || db.directory !== expectedDirectory) throw new Error('database_identity_mismatch');
  if (!await prisma.noroDataAccount.findUnique({ where: { id: accountId }, select: { id: true } })) throw new Error('fixture_owner_account_missing');

  const fixtureCompanyId = 'company:own:noro-local-fixture-software-company-v1';
  const priorCompany = await prisma.noroOwnedCompany.findUnique({ where: { id: fixtureCompanyId } });
  const companyPayload = {
    id: fixtureCompanyId, name: 'N0RO Local Fixture Software Company', legalName: 'N0RO Local Fixture Software Company',
    domain: 'noro-fixture-company.noro.invalid', website: null, country: 'US', region: null, industry: 'Software',
    description: 'Synthetic acceptance fixture; not a real organization, prospect, or research result.',
    companyClass: 'organization', identifiers: {}, publicProfiles: [], products: [], locations: [],
    sourceProvenance: [{ sourceId: 'N0RO_LOCAL_TEST_FIXTURE_ONLY', externalId: 'fixture-software-company-v1', observedAt, contentHash: sha('synthetic fixture input v1') }],
    firstSeenAt: observedAt, lastSeenAt: observedAt, confidence: 0.5, completeness: 0.4, sourceCount: 1, lastVerifiedAt: observedAt,
    classification: null, quality: null, topics: ['fixture-only'],
  };
  if (priorCompany) {
    const priorPayload = JSON.parse(priorCompany.payload);
    if (!priorPayload.sourceProvenance?.some(item => item.sourceId === 'N0RO_LOCAL_TEST_FIXTURE_ONLY')) throw new Error('fixture_company_id_collision');
  } else {
    await prisma.noroOwnedCompany.create({ data: { id: fixtureCompanyId, canonicalId: fixtureCompanyId, payload: JSON.stringify(companyPayload), companyClass: 'organization', domain: companyPayload.domain, sourceCount: 1 } });
  }

  const priorStore = await prisma.noroDataCommerceStore.findUnique({ where: { id: storeId } });
  if (priorStore) {
    const current = priorStore.current;
    if (priorStore.accountId !== accountId || current?.fixtureTag !== tag) throw new Error('fixture_store_collision_refused');
    const evidence = await prisma.noroDataCommerceDiscoveryEvidence.findUnique({ where: { id: evidenceId } });
    if (!evidence || evidence.accountId !== accountId || sha(evidence.body) !== evidence.contentHash) throw new Error('persisted_fixture_provenance_invalid');
    console.log(JSON.stringify({ result: 'already_seeded', fixtureOnly: true, companyId: fixtureCompanyId, storeId, evidenceHash: evidence.contentHash, database: db.db, directory: db.directory }));
  } else {
    await prisma.$transaction(async tx => {
      await tx.noroDataCommerceStore.create({ data: {
        id: storeId, accountId, domain: 'noro-fixture-store.noro.invalid', canonicalDomain: 'noro-fixture-store.noro.invalid',
        name: 'N0RO Labeled Fixture Storefront (Not a prospect)', sourceUrl, platform: 'shopify', provider: 'N0RO_LOCAL_TEST_FIXTURE_ONLY',
        discoverySource: 'N0RO_LOCAL_TEST_FIXTURE_ONLY', monitoringStatus: 'PAUSED', crawlStatus: 'IDLE',
        current: { fixtureTag: tag, claim: 'synthetic input only', verification: { status: 'UNKNOWN', source: null }, catalogReference: { provider: 'fixture-only' } },
        discoveredAt: new Date(observedAt), firstObservedAt: new Date(observedAt), lastObservedAt: new Date(observedAt), updatedAt: new Date(observedAt),
      } });
      await tx.noroDataCommerceSnapshot.create({ data: {
        id: snapshotId, accountId, storeId, observedAt: new Date(observedAt), complete: true, completeness: 'COMPLETE',
        catalog: { fixtureTag: tag, evidenceId, contentHash: hash }, changes: [],
      } });
      await tx.noroDataCommerceEvidence.create({ data: {
        id: `snapshot-${evidenceId}`, accountId, storeId, snapshotId, sourceUrl, fetchedAt: new Date(observedAt), contentHash: hash,
        contentType: 'application/json', body,
      } });
      await tx.noroDataCommerceDiscoveryEvidence.create({ data: {
        id: evidenceId, accountId, storeId, sourceUrl, fetchedAt: new Date(observedAt), contentHash: hash,
        contentType: 'application/json', body, method: tag,
      } });
      await tx.noroDataCommerceAssessment.create({ data: {
        id: `assessment:${tag.toLowerCase()}:${suffix}`, accountId, storeId, kind: 'COMPANY_RESOLUTION', observedAt: new Date(observedAt),
        payload: { status: 'RESOLVED', registryVerified: false, companyId: null, legalName: 'N0RO Labeled Fixture Storefront (Not a prospect)', operatingName: 'N0RO Labeled Fixture Storefront (Not a prospect)', facts: [], sources: [{ url: sourceUrl, retrievedAt: observedAt, contentHash: hash, classification: tag }] },
        evidenceIds: [evidenceId],
      } });
    });
    console.log(JSON.stringify({ result: 'seeded', fixtureOnly: true, companyId: fixtureCompanyId, storeId, evidenceId, evidenceHash: hash, sourceUrl, database: db.db, directory: db.directory }));
  }
} finally {
  await prisma.$disconnect();
}
