import type { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { canPersistProvider, licenseForProvider } from "./licensing";
import { contentHash } from "./canonical";

function id(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function nowIso() {
  return new Date().toISOString();
}

export type StoreOrigin = "STORE_HIT" | "REFRESH" | "UPSTREAM" | "DERIVED" | "SEARCH" | "BYOK";

export type StoredRecord = {
  id: string;
  capabilityId: string;
  source: string;
  canonicalKey: string;
  payload: string;
  normalizedPayload: string;
  contentHash: string;
  fetchedAt: string;
  refreshedAt: string;
  expiresAt: string;
  provenance: string;
  storagePolicy: string;
  redistributionPolicy: string;
  providerId: string;
  providerCostUsd: number;
  attribution: string | null;
};

export type ProviderEventKind = "fetch" | "coalesced" | "store_hit" | "derived";

export type DataLayer = {
  getFresh(canonicalKey: string): Promise<StoredRecord | undefined>;
  get(canonicalKey: string): Promise<StoredRecord | undefined>;
  put(input: {
    capabilityId: string;
    canonicalKey: string;
    providerId: string;
    payload: unknown;
    normalized: unknown;
    ttlSeconds: number;
    providerCostUsd: number;
    providerRequestId?: string;
  }): Promise<StoredRecord | undefined>;
  singleFlight<T>(canonicalKey: string, work: () => Promise<T>): Promise<{ coalesced: boolean; value: T }>;
  recordProviderEvent(input: {
    providerId: string;
    capabilityId: string;
    canonicalKey: string;
    costUsd: number;
    kind: ProviderEventKind;
    quotaUnits?: number;
  }): Promise<void>;
  providerStats(): Promise<{
    fetches: number;
    storeHits: number;
    coalesced: number;
    derived: number;
    providerCostUsd: number;
    quotaUnits: number;
    cacheHitRatio: number;
    byProvider: Record<
      string,
      { fetches: number; storeHits: number; quotaUnits: number; providerCostUsd: number }
    >;
  }>;
  search(query: string, limit?: number): Promise<StoredRecord[]>;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isFresh(expiresAt: string | Date): boolean {
  return new Date(expiresAt).getTime() > Date.now();
}

type ProviderEventRow = {
  kind: ProviderEventKind;
  costUsd: number;
  quotaUnits: number;
  providerId: string;
};

function summarizeProviderEvents(events: ProviderEventRow[]) {
  const fetches = events.filter((e) => e.kind === "fetch").length;
  const storeHits = events.filter((e) => e.kind === "store_hit").length;
  const served = fetches + storeHits;
  const byProvider: Record<
    string,
    { fetches: number; storeHits: number; quotaUnits: number; providerCostUsd: number }
  > = {};
  for (const e of events) {
    const row = (byProvider[e.providerId] ??= {
      fetches: 0,
      storeHits: 0,
      quotaUnits: 0,
      providerCostUsd: 0,
    });
    if (e.kind === "fetch") row.fetches += 1;
    if (e.kind === "store_hit") row.storeHits += 1;
    row.quotaUnits += e.quotaUnits;
    row.providerCostUsd += e.costUsd;
  }
  return {
    fetches,
    storeHits,
    coalesced: events.filter((e) => e.kind === "coalesced").length,
    derived: events.filter((e) => e.kind === "derived").length,
    providerCostUsd: events.reduce((s, e) => s + e.costUsd, 0),
    quotaUnits: events.reduce((s, e) => s + e.quotaUnits, 0),
    cacheHitRatio: served === 0 ? 0 : storeHits / served,
    byProvider,
  };
}

function toStored(row: {
  id: string;
  capabilityId: string;
  source: string;
  canonicalKey: string;
  payload: string;
  normalizedPayload: string;
  contentHash: string;
  fetchedAt: Date;
  refreshedAt: Date;
  expiresAt: Date;
  provenance: string;
  storagePolicy: string;
  redistributionPolicy: string;
  providerId: string;
  providerCostUsd: number;
  attribution: string | null;
}): StoredRecord {
  return {
    ...row,
    fetchedAt: row.fetchedAt.toISOString(),
    refreshedAt: row.refreshedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

export function createMemoryDataLayer(): DataLayer {
  const records = new Map<string, StoredRecord>();
  const inflight = new Map<string, Promise<unknown>>();
  const events: Array<{
    kind: ProviderEventKind;
    costUsd: number;
    quotaUnits: number;
    providerId: string;
  }> = [];

  const layer: DataLayer = {
    async getFresh(canonicalKey) {
      const row = records.get(canonicalKey);
      if (!row || !isFresh(row.expiresAt)) return undefined;
      return row;
    },
    async get(canonicalKey) {
      return records.get(canonicalKey);
    },
    async put(input) {
      if (!canPersistProvider(input.providerId)) return undefined;
      const lic = licenseForProvider(input.providerId);
      const ttl = Math.min(input.ttlSeconds, lic.permittedTtlSeconds || input.ttlSeconds);
      const hash = contentHash(input.normalized);
      const existing = records.get(input.canonicalKey);
      const ts = nowIso();
      const expires = new Date(Date.now() + ttl * 1000).toISOString();
      if (existing && existing.contentHash === hash) {
        existing.refreshedAt = ts;
        existing.expiresAt = expires;
        return existing;
      }
      const record: StoredRecord = {
        id: existing?.id ?? id("rec"),
        capabilityId: input.capabilityId,
        source: lic.source,
        canonicalKey: input.canonicalKey,
        payload: JSON.stringify(input.payload),
        normalizedPayload: JSON.stringify(input.normalized),
        contentHash: hash,
        fetchedAt: existing?.fetchedAt ?? ts,
        refreshedAt: ts,
        expiresAt: expires,
        provenance: "noro_store",
        storagePolicy: lic.storagePolicy,
        redistributionPolicy: lic.redistributionPolicy,
        providerId: input.providerId,
        providerCostUsd: input.providerCostUsd,
        attribution: lic.attributionRequirement,
      };
      records.set(input.canonicalKey, record);
      return record;
    },
    async singleFlight(canonicalKey, work) {
      const existing = inflight.get(canonicalKey);
      if (existing) {
        const value = (await existing) as Awaited<ReturnType<typeof work>>;
        return { coalesced: true, value };
      }
      let settle!: (value: unknown) => void;
      let fail!: (reason: unknown) => void;
      const gate = new Promise((resolve, reject) => {
        settle = resolve;
        fail = reject;
      });
      inflight.set(canonicalKey, gate);
      try {
        const value = await work();
        settle(value);
        return { coalesced: false, value };
      } catch (error) {
        fail(error);
        throw error;
      } finally {
        inflight.delete(canonicalKey);
      }
    },
    async recordProviderEvent(input) {
      events.push({
        kind: input.kind,
        costUsd: input.costUsd,
        quotaUnits: input.quotaUnits ?? 0,
        providerId: input.providerId,
      });
    },
    async providerStats() {
      return summarizeProviderEvents(events);
    },
    async search(query, limit = 20) {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return [...records.values()]
        .filter((r) => isFresh(r.expiresAt))
        .filter(
          (r) =>
            r.canonicalKey.toLowerCase().includes(q) ||
            r.normalizedPayload.toLowerCase().includes(q) ||
            r.capabilityId.toLowerCase().includes(q),
        )
        .slice(0, limit);
    },
  };
  return layer;
}

export function createPrismaDataLayer(client: PrismaClient): DataLayer {
  const memoryFallback = createMemoryDataLayer();
  const localInflight = new Map<string, Promise<unknown>>();

  const layer: DataLayer = {
    async getFresh(canonicalKey) {
      try {
        const row = await client.noroDataRecord.findUnique({ where: { canonicalKey } });
        if (!row || row.expiresAt.getTime() <= Date.now()) return undefined;
        return toStored(row);
      } catch {
        return memoryFallback.getFresh(canonicalKey);
      }
    },
    async get(canonicalKey) {
      try {
        const row = await client.noroDataRecord.findUnique({ where: { canonicalKey } });
        return row ? toStored(row) : undefined;
      } catch {
        return memoryFallback.get(canonicalKey);
      }
    },
    async put(input) {
      if (!canPersistProvider(input.providerId)) return undefined;
      const lic = licenseForProvider(input.providerId);
      const ttl = Math.min(input.ttlSeconds, lic.permittedTtlSeconds || input.ttlSeconds);
      const hash = contentHash(input.normalized);
      const expiresAt = new Date(Date.now() + ttl * 1000);
      try {
        const existing = await client.noroDataRecord.findUnique({
          where: { canonicalKey: input.canonicalKey },
        });
        if (existing && existing.contentHash === hash) {
          const updated = await client.noroDataRecord.update({
            where: { canonicalKey: input.canonicalKey },
            data: { refreshedAt: new Date(), expiresAt, providerCostUsd: input.providerCostUsd },
          });
          return toStored(updated);
        }
        const data = {
          id: existing?.id ?? id("rec"),
          capabilityId: input.capabilityId,
          source: lic.source,
          canonicalKey: input.canonicalKey,
          payload: JSON.stringify(input.payload),
          normalizedPayload: JSON.stringify(input.normalized),
          contentHash: hash,
          fetchedAt: existing?.fetchedAt ?? new Date(),
          refreshedAt: new Date(),
          expiresAt,
          provenance: "noro_store",
          storagePolicy: lic.storagePolicy,
          redistributionPolicy: lic.redistributionPolicy,
          providerId: input.providerId,
          providerCostUsd: input.providerCostUsd,
          providerRequestId: input.providerRequestId,
          attribution: lic.attributionRequirement,
        };
        const row = existing
          ? await client.noroDataRecord.update({
              where: { canonicalKey: input.canonicalKey },
              data,
            })
          : await client.noroDataRecord.create({ data });
        return toStored(row);
      } catch {
        return memoryFallback.put(input);
      }
    },
    async singleFlight(canonicalKey, work) {
      const local = localInflight.get(canonicalKey);
      if (local) {
        const value = (await local) as Awaited<ReturnType<typeof work>>;
        return { coalesced: true, value };
      }
      let settle!: (value: unknown) => void;
      let fail!: (reason: unknown) => void;
      const gate = new Promise((resolve, reject) => {
        settle = resolve;
        fail = reject;
      });
      localInflight.set(canonicalKey, gate);
      const owner = id("lk");
      try {
        let haveLock = false;
        try {
          await client.noroDataRefreshLock.deleteMany({
            where: { expiresAt: { lt: new Date() } },
          });
          await client.noroDataRefreshLock.create({
            data: {
              canonicalKey,
              owner,
              expiresAt: new Date(Date.now() + 15_000),
            },
          });
          haveLock = true;
        } catch {
          for (let i = 0; i < 50; i += 1) {
            await sleep(80);
            const fresh = await layer.getFresh(canonicalKey);
            if (fresh) {
              const value = await work();
              settle(value);
              return { coalesced: true, value };
            }
          }
        }
        const value = await work();
        settle(value);
        return { coalesced: !haveLock, value };
      } catch (error) {
        fail(error);
        throw error;
      } finally {
        localInflight.delete(canonicalKey);
        try {
          await client.noroDataRefreshLock.deleteMany({
            where: { canonicalKey, owner },
          });
        } catch {
          /* lock table may be absent */
        }
      }
    },
    async recordProviderEvent(input) {
      try {
        await client.noroDataProviderEvent.create({
          data: {
            id: id("pev"),
            providerId: input.providerId,
            capabilityId: input.capabilityId,
            canonicalKey: input.canonicalKey,
            costUsd: input.costUsd,
            kind: input.kind,
            quotaUnits: input.quotaUnits ?? 0,
          },
        });
      } catch {
        try {
          await client.noroDataProviderEvent.create({
            data: {
              id: id("pev"),
              providerId: input.providerId,
              capabilityId: input.capabilityId,
              canonicalKey: input.canonicalKey,
              costUsd: input.costUsd,
              kind: input.kind,
            },
          });
        } catch {
          await memoryFallback.recordProviderEvent(input);
        }
      }
    },
    async providerStats() {
      try {
        const rows = await client.noroDataProviderEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: 5_000,
        });
        return summarizeProviderEvents(
          rows.map((r) => ({
            kind: r.kind as ProviderEventKind,
            costUsd: r.costUsd,
            quotaUnits: "quotaUnits" in r ? Number(r.quotaUnits ?? 0) : 0,
            providerId: r.providerId,
          })),
        );
      } catch {
        return memoryFallback.providerStats();
      }
    },
    async search(query, limit = 20) {
      const q = query.trim();
      if (!q) return [];
      try {
        const rows = await client.noroDataRecord.findMany({
          where: {
            expiresAt: { gt: new Date() },
            OR: [
              { canonicalKey: { contains: q, mode: "insensitive" } },
              { normalizedPayload: { contains: q, mode: "insensitive" } },
              { capabilityId: { contains: q, mode: "insensitive" } },
            ],
          },
          take: limit,
          orderBy: { refreshedAt: "desc" },
        });
        return rows.map(toStored);
      } catch {
        return memoryFallback.search(query, limit);
      }
    },
  };
  return layer;
}
