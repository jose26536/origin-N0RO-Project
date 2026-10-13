import { PrismaClient } from '@prisma/client';
export const testDatabaseUrl = process.env.NORO_COMMERCE_TEST_DATABASE_URL;
if (testDatabaseUrl && !['127.0.0.1','localhost'].includes(new URL(testDatabaseUrl).hostname)) throw new Error('Commerce tests require an explicit isolated loopback database');
export function localTestDatabase() {
  if (!testDatabaseUrl) throw new Error('Isolated Commerce test database missing');
  return new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
}
