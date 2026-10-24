/** Seed the mission → identity → draft-path acceptance case into the disposable loopback DB only. No network, no contacts. */
import { PrismaClient } from '@prisma/client';
import { seedDraftPathFixture } from '../src/lib/ai-native/draft-path-fixture';

const databaseUrl = process.env.DATABASE_URL;
const expectedDirectory = process.env.NORO_LOCAL_TEST_DB_DATA_DIRECTORY;
const accountId = process.argv[2] ?? '';
if (process.env.NORO_ALLOW_LOCAL_TEST_FIXTURE_SEED !== '1') throw new Error('explicit_local_fixture_seed_opt_in_required');
if (process.env.NODE_ENV === 'production' || process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID || process.env.K_SERVICE || process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT) throw new Error('hosted_environment_refused');
if (!databaseUrl || !expectedDirectory || !expectedDirectory.startsWith('/private/tmp/noro-master-loop-') || !/^acct_[a-f0-9]{16,32}$/.test(accountId)) throw new Error('verified_private_database_and_account_required');
const url = new URL(databaseUrl);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '55459' || url.pathname !== '/noro_execution') throw new Error('loopback_disposable_database_required');
const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
async function main() {
  const [db] = await prisma.$queryRaw<{ db: string; address: string; port: number; directory: string }[]>`SELECT current_database() AS db, inet_server_addr()::text AS address, inet_server_port() AS port, current_setting('data_directory') AS directory`;
  if (db.db !== 'noro_execution' || !db.address.startsWith('127.0.0.1/') || Number(db.port) !== 55459 || db.directory !== expectedDirectory) throw new Error('database_identity_mismatch');
  if (!await prisma.noroDataAccount.findUnique({ where: { id: accountId }, select: { id: true } })) throw new Error('fixture_owner_account_missing');
  if (await prisma.noroDataCommerceStore.count({ where: { accountId } })) throw new Error('account_already_has_commerce_stores');
  const stores = await seedDraftPathFixture(prisma, accountId, `noro-draft-${accountId.slice(5, 13)}`);
  console.log(JSON.stringify({ result: 'seeded', accountId, stores: stores.map(s => ({ kind: s.kind, domain: s.domain, signals: s.signals })) }));
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
