/**
 * One-shot local acceptance fixture. This creates only a labeled trial
 * entitlement contract in an explicitly verified disposable loopback DB.
 * It does not create a Stripe event, payment, customer, or billing receipt.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL;
const expectedDirectory = process.env.NORO_LOCAL_TEST_DB_DATA_DIRECTORY;
if (process.env.NORO_ALLOW_LOCAL_TEST_ENTITLEMENT_SEED !== '1') throw new Error('explicit_local_seed_opt_in_required');
if (process.env.NODE_ENV === 'production') throw new Error('production_environment_refused');
if (process.env.FLY_APP_NAME || process.env.K_SERVICE || process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT) throw new Error('hosted_environment_refused');
if (!databaseUrl || !expectedDirectory || !expectedDirectory.startsWith('/private/tmp/noro-master-loop-')) throw new Error('verified_private_database_identity_required');
const url = new URL(databaseUrl);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '55459' || url.pathname !== '/noro_execution') throw new Error('loopback_disposable_database_required');
const explicitIds = process.argv.slice(2);
const accountFile = process.env.NORO_LOCAL_TEST_ACCOUNT_FILE;
let fileIds = [];
if (accountFile) {
  if (!['/private/tmp/noro-master-loop-v4-db/acceptance-accounts.json', '/private/tmp/noro-master-loop-v4-db/empty-tenant.json'].includes(accountFile)) throw new Error('unapproved_account_file_path');
  const fixtureAccounts = JSON.parse(await readFile(accountFile, 'utf8'));
  fileIds = accountFile.endsWith('/empty-tenant.json') ? [fixtureAccounts.accountId] : [fixtureAccounts.tenantA, fixtureAccounts.tenantB];
}
const accountIds = [...new Set(explicitIds.length ? explicitIds : fileIds)];
if (accountIds.length < 1 || accountIds.some(id => !/^acct_[a-f0-9]{16,32}$/.test(id))) throw new Error('explicit_valid_test_account_ids_required');

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
try {
  const identity = await prisma.$queryRaw`SELECT current_database() AS db, inet_server_addr()::text AS address, inet_server_port() AS port, current_setting('data_directory') AS directory`;
  const db = identity[0];
  if (db.db !== 'noro_execution' || !db.address.startsWith('127.0.0.1/') || Number(db.port) !== 55459 || db.directory !== expectedDirectory) {
    throw new Error('database_identity_mismatch');
  }
  const now = Math.floor(Date.now() / 1000);
  for (const accountId of accountIds) {
    const account = await prisma.noroDataAccount.findUnique({ where: { id: accountId }, select: { id: true } });
    assert.ok(account, 'test_account_not_found');
    const id = `local_test_leads:${accountId}`;
    const prior = await prisma.noroDataBillingContract.findUnique({ where: { id } });
    if (prior) {
      const details = JSON.parse(prior.details);
      if (details.localTestEntitlement?.scope !== 'disposable-local-acceptance-only' || prior.accountId !== accountId || prior.product !== 'leads') {
        throw new Error('refusing_to_replace_nonfixture_contract');
      }
      details.trialEnd = now + 7 * 24 * 60 * 60;
      details.trialStartedAt = now;
      details.status = 'trialing';
      details.suspended = false;
      await prisma.noroDataBillingContract.update({ where: { id }, data: { details: JSON.stringify(details) } });
    } else {
      const contract = {
        id,
        accountId,
        mode: 'live', // Local app requests live-mode contracts outside node:test.
        product: 'leads',
        plan: 'launch_trial',
        amountCents: 3900, // Catalog display metadata only; no charge or payment record.
        credits: 0,
        createdAt: Date.now(),
        lastEventCreated: 0,
        periodStart: 0,
        periodEnd: 0,
        terminal: false,
        suspended: false,
        status: 'trialing',
        settled: [],
        trialStartedAt: now,
        trialEnd: now + 7 * 24 * 60 * 60,
        localTestEntitlement: { scope: 'disposable-local-acceptance-only', payment: false, source: 'explicit guarded local seed' },
      };
      await prisma.noroDataBillingContract.create({ data: { id, accountId, mode: 'live', product: 'leads', details: JSON.stringify(contract) } });
    }
  }
  console.log(JSON.stringify({ result: 'seeded_local_test_entitlements', count: accountIds.length, database: db.db, address: '127.0.0.1', port: Number(db.port), dataDirectory: db.directory }));
} finally {
  await prisma.$disconnect();
}
