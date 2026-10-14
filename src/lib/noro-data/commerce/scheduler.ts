import { randomUUID } from 'node:crypto';
import type { PrismaClient, NoroDataCommerceJob } from '@prisma/client';
import { commerceId } from './identity';
import { AccessBlocked } from './access-policy';
import { PublicFetchError } from './public-fetch';
import { withCrawlLease } from './crawl-lease';
import { commerceFailure } from './failures';
export const RETRY_DELAYS_MS = [60000, 300000, 1800000, 7200000, 21600000] as const;
export const MAX_ATTEMPTS = 5;
export const LEASE_MS = 300000;
export async function withStoreCrawlLock<T>(db: PrismaClient, accountId: string, storeId: string, work: () => Promise<T>): Promise<T> {
  return withCrawlLease(db, accountId, storeId, work);
}
export class CommerceScheduler {
  constructor(private db: PrismaClient, private now: () => Date = () => new Date()) {}
  async enqueue(limit = 50, accountId?: string) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Invalid queue limit');
    const now = this.now();
    const due = await this.db.noroDataCommerceStore.findMany({ where: { accountId, monitoringStatus: 'ACTIVE', nextCrawlAt: { lte: now } }, select: {id:true,accountId:true}, orderBy: [{ nextCrawlAt: 'asc' }, { id: 'asc' }], take: limit });
    let enqueued = 0;
    for (const store of due) {
      const id = commerceId(store.accountId, store.id, 'monitoring-job');
      enqueued += await this.db.$transaction(async tx => {
        // Serialize both unique-index checks for concurrent enqueue of this store.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('noro-commerce-enqueue'), hashtext(${id}))`;
        const stillDue = await tx.noroDataCommerceStore.findFirst({ where: { id: store.id, accountId: store.accountId, monitoringStatus: 'ACTIVE', nextCrawlAt: { lte: now } }, select:{id:true} });
        if (!stillDue) return 0;
        return tx.$executeRaw`INSERT INTO "NoroDataCommerceJob" ("id","accountId","storeId","state","dueAt","attempts","createdAt") VALUES (${id},${store.accountId},${store.id},'QUEUED',${now},0,${now}) ON CONFLICT ("id") DO UPDATE SET "state"='QUEUED', "dueAt"=${now}, "attempts"=0, "leaseToken"=NULL, "leaseUntil"=NULL, "finishedAt"=NULL WHERE "NoroDataCommerceJob"."state" IN ('SUCCEEDED','FAILED','BLOCKED')`;
      });
    }
    return enqueued;
  }
  async claim(accountId?: string): Promise<NoroDataCommerceJob | null> {
    const now = this.now(); const token = randomUUID(); const until = new Date(now.getTime() + LEASE_MS);
    let exhausted = false;
    const claimed = await this.db.$transaction(async tx => {
      const jobs = await tx.$queryRaw<NoroDataCommerceJob[]>`SELECT j.* FROM "NoroDataCommerceJob" j JOIN "NoroDataCommerceStore" s ON s."id"=j."storeId" AND s."accountId"=j."accountId" WHERE s."monitoringStatus"='ACTIVE' AND (${accountId ?? null}::text IS NULL OR j."accountId"=${accountId ?? null}) AND ((j."state"='QUEUED' AND j."dueAt"<=${now}) OR (j."state"='RUNNING' AND j."leaseUntil"<=${now})) ORDER BY j."dueAt", j."id" FOR UPDATE OF j SKIP LOCKED LIMIT 1`;
      if (!jobs.length) return null;
      const job = jobs[0];
      // An exhausted crashed worker is terminal too: never retry forever across restarts.
      if (job.attempts >= MAX_ATTEMPTS) {
        exhausted = true;
        await tx.noroDataCommerceJob.update({ where: { id: job.id }, data: { state: 'FAILED', finishedAt: now, leaseToken: null, leaseUntil: null } });
        await tx.noroDataCommerceStore.updateMany({ where: { id: job.storeId, accountId: job.accountId }, data: { monitoringStatus: 'FAILED', crawlStatus: 'FAILED', crawlFailureReason: 'RETRY_LIMIT_AFTER_INTERRUPTION' } });
        return null;
      }
      await tx.noroDataCommerceAttempt.updateMany({ where: { jobId: job.id, accountId: job.accountId, status: 'RUNNING' }, data: { status: 'INTERRUPTED', finishedAt: now, failureReason: 'WORKER_LEASE_EXPIRED' } });
      return tx.noroDataCommerceJob.update({ where: { id: job.id }, data: { state: 'RUNNING', leaseToken: token, leaseUntil: until, attempts: { increment: 1 } } });
    });
    return exhausted ? this.claim(accountId) : claimed;
  }
  async processOne(observe: (accountId: string, storeId: string, url: string, provider: string) => Promise<unknown>, accountId?: string) {
    const job = await this.claim(accountId); if (!job) return false;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    try {
      await withStoreCrawlLock(this.db, job.accountId, job.storeId, async () => {
        const store = await this.db.noroDataCommerceStore.findFirst({ where: { id: job.storeId, accountId: job.accountId, monitoringStatus: 'ACTIVE' }, select:{id:true,accountId:true,sourceUrl:true,provider:true,crawlInterval:true} });
        if (!store) throw new AccessBlocked();
        const attemptId = randomUUID(); const startedAt = this.now();
        await this.db.$transaction(async tx => {
          await tx.noroDataCommerceAttempt.create({ data: { id: attemptId, accountId: job.accountId, storeId: job.storeId, jobId: job.id, number: job.attempts, startedAt, status: 'RUNNING' } });
          await tx.noroDataCommerceStore.updateMany({ where: { id: job.storeId, accountId: job.accountId }, data: { crawlStatus: 'RUNNING', crawlFailureReason: null } });
        });
        heartbeat = setInterval(() => { void this.db.noroDataCommerceJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken }, data: { leaseUntil: new Date(this.now().getTime() + LEASE_MS) } }).catch(() => {}); }, 30000);
        try {
          const result = await observe(job.accountId, job.storeId, store.sourceUrl, store.provider);
          const reported = result && typeof result === 'object' && 'completeness' in result ? result.completeness : 'UNKNOWN';
          const completeness = typeof reported === 'string' && ['COMPLETE','PARTIAL','BLOCKED','UNKNOWN'].includes(reported) ? reported : 'UNKNOWN';
          const finishedAt = this.now();
          await this.db.$transaction(async tx => {
            const owned = await tx.noroDataCommerceJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, state: 'RUNNING' }, data: { state: 'SUCCEEDED', finishedAt, leaseToken: null, leaseUntil: null } });
            if (!owned.count) throw new Error('Worker lost lease');
            await tx.noroDataCommerceAttempt.update({ where: { id: attemptId }, data: { finishedAt, status: 'SUCCEEDED', completeness } });
            await tx.noroDataCommerceStore.updateMany({ where: { id: job.storeId, accountId: job.accountId }, data: { crawlStatus: 'IDLE', crawlFailureReason: null, lastSuccessfulCrawlAt: finishedAt, nextCrawlAt: new Date(finishedAt.getTime() + store.crawlInterval * 1000) } });
          });
        } catch (error) {
          const finishedAt = this.now(); const blocked = error instanceof AccessBlocked || (error instanceof PublicFetchError && error.blocked) || /HTTP (401|403)|access blocked/i.test(error instanceof Error ? error.message : '');
          const failure=commerceFailure(error);
          const terminal = blocked || !failure.retryable || job.attempts >= MAX_ATTEMPTS;
          const reason = blocked ? 'PUBLIC_ACCESS_BLOCKED' : failure.code;
          const dueAt = new Date(finishedAt.getTime() + RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)]);
          await this.db.$transaction(async tx => {
            const owned = await tx.noroDataCommerceJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken }, data: { state: terminal ? (blocked ? 'BLOCKED' : 'FAILED') : 'QUEUED', dueAt, finishedAt: terminal ? finishedAt : null, leaseToken: null, leaseUntil: null } });
            await tx.noroDataCommerceAttempt.update({ where: { id: attemptId }, data: { finishedAt, status: blocked ? 'BLOCKED' : 'FAILED', failureReason: reason, completeness: blocked ? 'BLOCKED' : 'UNKNOWN' } });
            if (owned.count) await tx.noroDataCommerceStore.updateMany({ where: { id: job.storeId, accountId: job.accountId }, data: { crawlStatus: blocked ? 'BLOCKED' : 'FAILED', monitoringStatus: terminal ? 'FAILED' : 'ACTIVE', crawlFailureReason: reason, nextCrawlAt: dueAt } });
          });
        }
      });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'Crawl already running') throw error;
      await this.db.noroDataCommerceJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken }, data: { state: 'QUEUED', dueAt: new Date(this.now().getTime() + 60000), attempts: { decrement: 1 }, leaseToken: null, leaseUntil: null } });
    } finally { if (heartbeat) clearInterval(heartbeat); }
    return true;
  }
  async tick(observe: Parameters<CommerceScheduler['processOne']>[0], limit = 50) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Invalid batch limit');
    await this.enqueue(limit); let processed = 0;
    while (processed < limit && await this.processOne(observe)) processed++;
    return processed;
  }
  async reconcile(accountId:string){
    const now=this.now();
    return this.db.$transaction(async tx=>{
      const expired=await tx.noroDataCommerceJob.findMany({where:{accountId,state:'RUNNING',leaseUntil:{lte:now}}});
      let recovered=0;
      for(const job of expired){
        const terminal=job.attempts>=MAX_ATTEMPTS;
        const owned=await tx.noroDataCommerceJob.updateMany({where:{id:job.id,accountId,state:'RUNNING',leaseToken:job.leaseToken,leaseUntil:{lte:now}},data:{state:terminal?'FAILED':'QUEUED',leaseToken:null,leaseUntil:null,dueAt:now,finishedAt:terminal?now:null}});
        if(!owned.count)continue;
        recovered++;await tx.noroDataCommerceAttempt.updateMany({where:{jobId:job.id,accountId,status:'RUNNING'},data:{status:'INTERRUPTED',finishedAt:now,failureReason:'WORKER_LEASE_EXPIRED'}});
        await tx.noroDataCommerceStore.updateMany({where:{id:job.storeId,accountId},data:{crawlStatus:'FAILED',crawlFailureReason:'WORKER_LEASE_EXPIRED',monitoringStatus:terminal?'FAILED':'ACTIVE'}});
      }
      return recovered;
    },{timeout:10000});
  }
}
