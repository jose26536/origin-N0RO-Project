import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { commerceId } from './identity';

const context = new AsyncLocalStorage<{ accountId: string; storeId: string; token: string; signal: AbortSignal }>();
export const CRAWL_LEASE_MS = 300000;
export function crawlSignal() { return context.getStore()?.signal; }
// The row is locked only during a persistence transaction. Network access never holds a connection.
export async function fenceCrawl(tx: Prisma.TransactionClient, accountId: string, storeId: string) {
  const lease = context.getStore();
  if (!lease) return; // Explicit ingestion without a crawl still uses the repository's transaction lock.
  lease.signal.throwIfAborted();
  if (lease.accountId !== accountId || lease.storeId !== storeId) throw new Error('Invalid store mapping');
  const rows = await tx.$queryRaw<{ token: string }[]>`SELECT "token" FROM "NoroDataCommerceCrawlLease" WHERE "id"=${commerceId(accountId, storeId)} AND "token"=${lease.token} AND "expiresAt">clock_timestamp() FOR UPDATE`;
  if (!rows.length) throw new Error('Worker lost crawl lease');
}
export async function withCrawlLease<T>(db: PrismaClient, accountId: string, storeId: string, work: () => Promise<T>): Promise<T> {
  const id = commerceId(accountId, storeId); const token = randomUUID(); const abort = new AbortController();
  const acquired = await db.$executeRaw`INSERT INTO "NoroDataCommerceCrawlLease" ("id","accountId","storeId","token","expiresAt") VALUES (${id},${accountId},${storeId},${token},clock_timestamp()+interval '5 minutes') ON CONFLICT ("id") DO UPDATE SET "token"=EXCLUDED."token", "expiresAt"=EXCLUDED."expiresAt" WHERE "NoroDataCommerceCrawlLease"."expiresAt"<=clock_timestamp()`;
  if (!acquired) throw new Error('Crawl already running');
  let renewing = false;
  const heartbeat = setInterval(() => {
    if (renewing) return; renewing = true;
    void db.$executeRaw`UPDATE "NoroDataCommerceCrawlLease" SET "expiresAt"=clock_timestamp()+interval '5 minutes' WHERE "id"=${id} AND "token"=${token} AND "expiresAt">clock_timestamp()`
      .then(n => { if (!n) abort.abort(new Error('Worker lost crawl lease')); })
      .catch(() => abort.abort(new Error('Crawl lease renewal unavailable'))).finally(() => { renewing = false; });
  }, 30000);
  try { return await context.run({ accountId, storeId, token, signal: abort.signal }, async () => { const result = await work(); abort.signal.throwIfAborted(); return result; }); }
  finally { clearInterval(heartbeat); await db.$executeRaw`DELETE FROM "NoroDataCommerceCrawlLease" WHERE "id"=${id} AND "token"=${token}`; }
}
