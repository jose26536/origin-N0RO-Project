import type { PrismaClient } from "@prisma/client";
import {
  getKnowledgeStore,
  type IntelChange,
  type IntelEntity,
  type IntelRelationship,
  type IntelSnapshot,
  type KnowledgeStore,
} from "./intelligence";

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function hydrateKnowledge(client: PrismaClient, store = getKnowledgeStore()): Promise<void> {
  try {
    const entities = await client.noroDataEntity.findMany();
    for (const row of entities) {
      store.upsertEntity({
        id: row.id,
        type: row.type as IntelEntity["type"],
        canonicalKey: row.canonicalKey,
        displayName: row.displayName,
        source: row.source,
        storagePolicy: row.storagePolicy,
        attributes: parseJson(row.attributes, {}),
        createdAt: row.createdAt.toISOString(),
      });
    }
    const rels = await client.noroDataRelationship.findMany();
    for (const row of rels) {
      store.loadRelationship({
        id: row.id,
        fromId: row.fromId,
        toId: row.toId,
        kind: row.kind,
        confidence: row.confidence,
        method: row.method === "ai" ? "ai" : "deterministic",
        reason: row.reason,
        evidence: parseJson(row.evidence, {}),
        modelVersion: row.modelVersion,
        canonical: row.canonical,
        createdAt: row.createdAt.toISOString(),
      } satisfies IntelRelationship);
    }
    const snaps = await client.noroDataSnapshot.findMany();
    for (const row of snaps) {
      store.loadSnapshot({
        id: row.id,
        entityId: row.entityId,
        metric: row.metric,
        value: row.value,
        observedAt: row.observedAt.toISOString(),
        source: row.source,
        provenance: row.provenance,
        confidence: row.confidence,
        acquisitionId: row.acquisitionId ?? undefined,
        providerTimestamp: row.providerTimestamp?.toISOString(),
        createdAt: row.createdAt.toISOString(),
      } satisfies IntelSnapshot);
    }
    const chgs = await client.noroDataChangeEvent.findMany();
    for (const row of chgs) {
      store.loadChange({
        id: row.id,
        entityId: row.entityId,
        kind: row.kind as IntelChange["kind"],
        metric: row.metric,
        fromValue: row.fromValue,
        toValue: row.toValue,
        fromSnapshotId: row.fromSnapshotId,
        toSnapshotId: row.toSnapshotId,
        observedAt: row.observedAt.toISOString(),
        evidence: parseJson(row.evidence, {}),
        createdAt: row.createdAt.toISOString(),
      });
    }
    const sigs = await client.noroDataSignal.findMany();
    for (const row of sigs) {
      store.loadSignal({
        id: row.id,
        entityId: row.entityId,
        method: row.method,
        algorithmVersion: row.algorithmVersion,
        signals: parseJson(row.signals, {
          growthRate: null,
          velocity: null,
          acceleration: null,
          momentum: null,
          activityScore: null,
          freshnessScore: 0,
          sourceCoverage: 0,
          confidenceScore: 0,
          observationCount: 0,
        }),
        evidence: parseJson(row.evidence, {}),
        inputObservationIds: parseJson(row.inputObservationIds, []),
        createdAt: row.createdAt.toISOString(),
      });
    }
    const lists = await client.noroDataWatchlist.findMany({ include: { items: true } });
    for (const row of lists) {
      store.watchlists.set(row.id, {
        id: row.id,
        accountId: row.accountId,
        name: row.name,
        createdAt: row.createdAt.toISOString(),
        items: row.items.map((i) => ({
          id: i.id,
          targetKey: i.targetKey,
          targetType: i.targetType,
          createdAt: i.createdAt.toISOString(),
        })),
      });
    }
  } catch {
    /* tables may not exist yet; boot SQL is fail-open */
  }
}

async function createManyChunked<T extends Record<string, unknown>>(
  write: (chunk: T[]) => Promise<unknown>,
  rows: T[],
  size = 200,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    await write(rows.slice(i, i + size));
  }
}

export async function flushKnowledge(
  client: PrismaClient,
  store: KnowledgeStore = getKnowledgeStore(),
  opts?: { strict?: boolean },
): Promise<number> {
  let n = 0;
  try {
    const entities = [...store.entities.values()].map((entity) => ({
      id: entity.id,
      type: entity.type,
      canonicalKey: entity.canonicalKey,
      displayName: entity.displayName,
      source: entity.source,
      storagePolicy: entity.storagePolicy,
      attributes: JSON.stringify(entity.attributes),
    }));
    await createManyChunked(
      (chunk) => client.noroDataEntity.createMany({ data: chunk, skipDuplicates: true }),
      entities,
    );
    n += entities.length;

    const rels = store.relationships.map((rel) => ({
      id: rel.id,
      fromId: rel.fromId,
      toId: rel.toId,
      kind: rel.kind,
      confidence: rel.confidence,
      method: rel.method,
      reason: rel.reason,
      evidence: JSON.stringify(rel.evidence),
      modelVersion: rel.modelVersion,
      canonical: rel.canonical,
    }));
    await createManyChunked(
      (chunk) => client.noroDataRelationship.createMany({ data: chunk, skipDuplicates: true }),
      rels,
    );
    n += rels.length;

    const snaps = store.snapshots.map((snap) => ({
      id: snap.id,
      entityId: snap.entityId,
      metric: snap.metric,
      value: snap.value,
      observedAt: new Date(snap.observedAt),
      source: snap.source,
      provenance: snap.provenance,
      confidence: snap.confidence,
      acquisitionId: snap.acquisitionId,
      providerTimestamp: snap.providerTimestamp ? new Date(snap.providerTimestamp) : null,
    }));
    await createManyChunked(
      (chunk) => client.noroDataSnapshot.createMany({ data: chunk, skipDuplicates: true }),
      snaps,
    );
    n += snaps.length;

    const chgs = store.changes.map((chg) => ({
      id: chg.id,
      entityId: chg.entityId,
      kind: chg.kind,
      metric: chg.metric,
      fromValue: chg.fromValue,
      toValue: chg.toValue,
      fromSnapshotId: chg.fromSnapshotId,
      toSnapshotId: chg.toSnapshotId,
      observedAt: new Date(chg.observedAt),
      evidence: JSON.stringify(chg.evidence),
    }));
    await createManyChunked(
      (chunk) => client.noroDataChangeEvent.createMany({ data: chunk, skipDuplicates: true }),
      chgs,
    );
    n += chgs.length;

    const sigs = store.signals.map((sig) => ({
      id: sig.id,
      entityId: sig.entityId,
      method: sig.method,
      algorithmVersion: sig.algorithmVersion,
      signals: JSON.stringify(sig.signals),
      evidence: JSON.stringify(sig.evidence),
      inputObservationIds: JSON.stringify(sig.inputObservationIds),
    }));
    await createManyChunked(
      (chunk) => client.noroDataSignal.createMany({ data: chunk, skipDuplicates: true }),
      sigs,
    );
    n += sigs.length;

    const ranks = store.rankings.map((row) => ({
      id: row.id,
      rankingVersion: row.rankingVersion,
      category: row.category,
      timeWindow: row.timeWindow,
      rank: row.rank,
      entityId: row.entityId,
      score: row.score,
      explanation: JSON.stringify(row.explanation),
      inputObservationIds: JSON.stringify(row.inputObservationIds),
    }));
    await createManyChunked(
      (chunk) => client.noroDataRankingRow.createMany({ data: chunk, skipDuplicates: true }),
      ranks,
    );
    n += ranks.length;

    for (const wl of store.watchlists.values()) {
      await client.noroDataWatchlist.upsert({
        where: { id: wl.id },
        create: { id: wl.id, accountId: wl.accountId, name: wl.name },
        update: { name: wl.name },
      });
      for (const item of wl.items) {
        await client.noroDataWatchlistItem.upsert({
          where: { watchlistId_targetKey: { watchlistId: wl.id, targetKey: item.targetKey } },
          create: {
            id: item.id,
            watchlistId: wl.id,
            targetKey: item.targetKey,
            targetType: item.targetType,
          },
          update: {},
        });
      }
    }
    return n;
  } catch (error) {
    if (opts?.strict) throw error;
    return n;
  }
}
