import type { PrismaClient } from '@prisma/client';
export async function monitoringSummary(db: PrismaClient, accountId: string, now = new Date()) {
  const where = { accountId };
  const [total, active, due, successful, failed, observations, events, oldest, newest, fresh, stale, unobserved] = await Promise.all([
    db.noroDataCommerceStore.count({ where }),
    db.noroDataCommerceStore.count({ where: { ...where, monitoringStatus: 'ACTIVE' } }),
    db.noroDataCommerceStore.count({ where: { ...where, monitoringStatus: 'ACTIVE', nextCrawlAt: { lte: now } } }),
    db.noroDataCommerceAttempt.count({ where: { ...where, status: 'SUCCEEDED' } }),
    db.noroDataCommerceAttempt.count({ where: { ...where, status: { in: ['FAILED','BLOCKED','INTERRUPTED'] } } }),
    db.noroDataCommerceObservation.count({ where }), db.noroDataCommerceChange.count({ where }),
    db.noroDataCommerceObservation.findFirst({ where, orderBy: { observedAt: 'asc' }, select: { observedAt: true } }),
    db.noroDataCommerceObservation.findFirst({ where, orderBy: { observedAt: 'desc' }, select: { observedAt: true } }),
    db.noroDataCommerceStore.count({ where: { ...where, lastObservedAt: { gte: new Date(now.getTime() - 86400000) } } }),
    db.noroDataCommerceStore.count({ where: { ...where, lastObservedAt: { lt: new Date(now.getTime() - 86400000) } } }),
    db.noroDataCommerceStore.count({ where: { ...where, lastObservedAt: null } }),
  ]);
  return { totalRegisteredStores: total, activelyMonitoredStores: active, dueStores: due, successfulCrawls: successful, failedCrawls: failed, observationsWritten: observations, changeEventsCreated: events, signalsCreated: events, oldestObservation: oldest?.observedAt ?? null, newestObservation: newest?.observedAt ?? null, freshness: { within24h: fresh, olderThan24h: stale, neverObserved: unobserved } };
}
