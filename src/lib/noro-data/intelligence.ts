/**
 * NORO intelligence graph: entities, deterministic joins, append-only snapshots,
 * change events, derived signals, rankings, watchlists, agent audit.
 *
 * Numerical metrics are computed only from stored observations.
 * YouTube/web TTL cache is never promoted into this historical corpus.
 */
import { createHash, randomBytes } from "node:crypto";
import { licenseForProvider } from "./licensing";
import type { CapabilitySpec, ProviderFetchResult } from "./types";

export const RANKING_VERSION = "rank.v1.abs-growth";
export const SIGNAL_VERSION = "signal.v1.delta";
export const CANONICAL_JOIN_THRESHOLD = 0.99;
export const AI_JOIN_MIN_CANONICAL = 0.85;

export type EntityType =
  | "currency"
  | "fx_pair"
  | "topic"
  | "company"
  | "website"
  | "content"
  | "video"
  | "channel"
  | "metric"
  | "country"
  | "person"
  | "domain"
  | "job";

export type ChangeKind =
  | "NEW"
  | "REMOVED"
  | "INCREASED"
  | "DECREASED"
  | "CHANGED"
  | "ACCELERATING"
  | "DECELERATING";

export type IntelEntity = {
  id: string;
  type: EntityType;
  canonicalKey: string;
  displayName: string;
  source: string;
  storagePolicy: string;
  attributes: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type IntelRelationship = {
  id: string;
  fromId: string;
  toId: string;
  kind: string;
  confidence: number;
  method: "deterministic" | "ai";
  reason: string;
  evidence: Record<string, unknown>;
  modelVersion: string | null;
  canonical: boolean;
  createdAt: string;
};

export type IntelSnapshot = {
  id: string;
  entityId: string;
  metric: string;
  value: number;
  observedAt: string;
  source: string;
  provenance: string;
  confidence: number;
  acquisitionId?: string;
  providerTimestamp?: string;
  createdAt: string;
};

export type IntelChange = {
  id: string;
  entityId: string;
  kind: ChangeKind;
  metric: string | null;
  fromValue: number | null;
  toValue: number | null;
  fromSnapshotId: string | null;
  toSnapshotId: string | null;
  observedAt: string;
  evidence: Record<string, unknown>;
  createdAt: string;
};

export type IntelSignal = {
  id: string;
  entityId: string;
  method: string;
  algorithmVersion: string;
  signals: {
    growthRate: number | null;
    velocity: number | null;
    acceleration: number | null;
    momentum: number | null;
    activityScore: number | null;
    freshnessScore: number;
    sourceCoverage: number;
    confidenceScore: number;
    observationCount: number;
  };
  evidence: Record<string, unknown>;
  inputObservationIds: string[];
  createdAt: string;
};

export type IntelRanking = {
  id: string;
  rankingVersion: string;
  category: string;
  timeWindow: string;
  rank: number;
  entityId: string;
  score: number;
  explanation: Record<string, unknown>;
  inputObservationIds: string[];
  createdAt: string;
};

export type IntelWatchlist = {
  id: string;
  accountId: string;
  name: string;
  createdAt: string;
  items: Array<{ id: string; targetKey: string; targetType: string; createdAt: string }>;
};

export type IntelAgentRun = {
  id: string;
  agent: string;
  inputIds: string[];
  outputIds: string[];
  model: string | null;
  confidence: number | null;
  costUsd: number;
  durationMs: number;
  status: "ok" | "error" | "skipped";
  error: string | null;
  createdAt: string;
};

function nid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function nowIso() {
  return new Date().toISOString();
}

function dateIso(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return `${date}T00:00:00.000Z`;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return nowIso();
  return d.toISOString();
}

export function currencyEntityId(code: string) {
  return `currency:${code.toUpperCase()}`;
}

export function pairEntityId(base: string, quote: string) {
  return `fxpair:${base.toUpperCase()}/${quote.toUpperCase()}`;
}

export function topicEntityId(slug: string) {
  return `topic:${slug.toLowerCase()}`;
}

export function websiteEntityId(domain: string) {
  return `website:${canonicalDomain(domain)}`;
}

export function companyEntityId(slug: string) {
  return `company:${slug.toLowerCase()}`;
}

export function personEntityId(slug: string) {
  return `person:${slug.toLowerCase()}`;
}

export function jobEntityId(slug: string) {
  return `job:${slug.toLowerCase()}`;
}

export function metricEntityId(source: string, key: string) {
  return `metric:${source}:${key}`;
}

export function canonicalDomain(value: string): string {
  try {
    const url = value.includes("://") ? new URL(value) : new URL(`https://${value}`);
    return url.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return value.replace(/^www\./i, "").toLowerCase();
  }
}

export function historicalTrackingAllowed(providerId: string): boolean {
  const lic = licenseForProvider(providerId);
  return (
    lic.storagePolicy === "reusable_attributed" &&
    lic.redistributionPolicy === "permitted" &&
    lic.derivativeNormalizedPermitted
  );
}

export type KnowledgeStore = ReturnType<typeof createKnowledgeStore>;

export function createKnowledgeStore() {
  const entities = new Map<string, IntelEntity>();
  const byCanonical = new Map<string, string>();
  const relationships: IntelRelationship[] = [];
  const snapshots: IntelSnapshot[] = [];
  const snapshotKeys = new Set<string>();
  const changes: IntelChange[] = [];
  const signals: IntelSignal[] = [];
  const rankings: IntelRanking[] = [];
  const watchlists = new Map<string, IntelWatchlist>();
  const agentRuns: IntelAgentRun[] = [];
  let providerCalls = 0;
  let providerCallsAvoided = 0;
  let acquisitionCostUsd = 0;

  function upsertEntity(input: Omit<IntelEntity, "createdAt" | "updatedAt"> & { createdAt?: string }) {
    const existing = entities.get(input.id) ?? (input.canonicalKey ? entities.get(byCanonical.get(input.canonicalKey) ?? "") : undefined);
    const ts = nowIso();
    if (existing) {
      existing.displayName = input.displayName || existing.displayName;
      existing.attributes = { ...existing.attributes, ...input.attributes };
      existing.updatedAt = ts;
      return existing;
    }
    const row: IntelEntity = {
      ...input,
      createdAt: input.createdAt ?? ts,
      updatedAt: ts,
    };
    entities.set(row.id, row);
    byCanonical.set(row.canonicalKey, row.id);
    return row;
  }

  function relate(input: Omit<IntelRelationship, "id" | "createdAt" | "canonical"> & { canonical?: boolean }) {
    const dup = relationships.find(
      (r) => r.fromId === input.fromId && r.toId === input.toId && r.kind === input.kind,
    );
    if (dup) return dup;
    const canonical =
      input.canonical ??
      (input.method === "deterministic" && input.confidence >= CANONICAL_JOIN_THRESHOLD);
    if (input.method === "ai" && input.confidence < AI_JOIN_MIN_CANONICAL) {
      const row: IntelRelationship = {
        id: nid("rel"),
        ...input,
        canonical: false,
        createdAt: nowIso(),
      };
      relationships.push(row);
      return row;
    }
    const row: IntelRelationship = {
      id: nid("rel"),
      ...input,
      canonical,
      createdAt: nowIso(),
    };
    relationships.push(row);
    return row;
  }

  function appendSnapshot(input: Omit<IntelSnapshot, "id" | "createdAt">): {
    snapshot: IntelSnapshot | null;
    created: boolean;
    change: IntelChange | null;
  } {
    const key = `${input.entityId}|${input.metric}|${input.observedAt}|${input.source}`;
    if (snapshotKeys.has(key)) {
      const existing = snapshots.find(
        (s) =>
          s.entityId === input.entityId &&
          s.metric === input.metric &&
          s.observedAt === input.observedAt &&
          s.source === input.source,
      )!;
      return { snapshot: existing, created: false, change: null };
    }
    const prev = snapshots
      .filter((s) => s.entityId === input.entityId && s.metric === input.metric && s.observedAt < input.observedAt && (s.source === input.source || input.metric === "source_count" || input.metric === "profile_hash"))
      .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
      .at(-1);
    const snapshot: IntelSnapshot = { ...input, id: nid("snap"), createdAt: nowIso() };
    snapshots.push(snapshot);
    snapshotKeys.add(key);

    let change: IntelChange | null = null;
    if (!prev) {
      change = {
        id: nid("chg"),
        entityId: input.entityId,
        kind: "NEW",
        metric: input.metric,
        fromValue: null,
        toValue: input.value,
        fromSnapshotId: null,
        toSnapshotId: snapshot.id,
        observedAt: input.observedAt,
        evidence: { source: input.source },
        createdAt: nowIso(),
      };
    } else if (input.value > prev.value) {
      change = {
        id: nid("chg"),
        entityId: input.entityId,
        kind: "INCREASED",
        metric: input.metric,
        fromValue: prev.value,
        toValue: input.value,
        fromSnapshotId: prev.id,
        toSnapshotId: snapshot.id,
        observedAt: input.observedAt,
        evidence: { delta: input.value - prev.value },
        createdAt: nowIso(),
      };
    } else if (input.value < prev.value) {
      change = {
        id: nid("chg"),
        entityId: input.entityId,
        kind: "DECREASED",
        metric: input.metric,
        fromValue: prev.value,
        toValue: input.value,
        fromSnapshotId: prev.id,
        toSnapshotId: snapshot.id,
        observedAt: input.observedAt,
        evidence: { delta: input.value - prev.value },
        createdAt: nowIso(),
      };
    } else {
      change = {
        id: nid("chg"),
        entityId: input.entityId,
        kind: "CHANGED",
        metric: input.metric,
        fromValue: prev.value,
        toValue: input.value,
        fromSnapshotId: prev.id,
        toSnapshotId: snapshot.id,
        observedAt: input.observedAt,
        evidence: { note: "observation recorded; value unchanged" },
        createdAt: nowIso(),
      };
    }
    if (change && change.kind !== "CHANGED") changes.push(change);
    else if (change && change.kind === "CHANGED" && prev && input.value !== prev.value) {
      changes.push(change);
    }
    return { snapshot, created: true, change: change.kind === "CHANGED" && input.value === prev?.value ? null : change };
  }

  function computeSignal(entityId: string, metric = "value"): IntelSignal | null {
    const series = snapshots
      .filter((s) => s.entityId === entityId && s.metric === metric)
      .sort((a, b) => a.observedAt.localeCompare(b.observedAt));
    if (series.length < 2) return null;
    const first = series[0]!;
    const last = series[series.length - 1]!;
    const mid = series.length >= 3 ? series[series.length - 2]! : first;
    const days = Math.max(
      1 / 24,
      (new Date(last.observedAt).getTime() - new Date(first.observedAt).getTime()) / 86_400_000,
    );
    const growthRate = first.value === 0 ? null : (last.value - first.value) / Math.abs(first.value) / days;
    const dtLast = Math.max(
      1 / 24,
      (new Date(last.observedAt).getTime() - new Date(mid.observedAt).getTime()) / 86_400_000,
    );
    const velocity = (last.value - mid.value) / dtLast;
    const dtPrev = Math.max(
      1 / 24,
      (new Date(mid.observedAt).getTime() - new Date(first.observedAt).getTime()) / 86_400_000,
    );
    const prevVelocity = series.length >= 3 ? (mid.value - first.value) / dtPrev : null;
    const acceleration = prevVelocity == null ? null : (velocity - prevVelocity) / Math.max(dtLast, 1 / 24);
    const momentum = growthRate == null ? null : Math.sign(velocity) * Math.abs(growthRate);
    const ageHours = (Date.now() - new Date(last.observedAt).getTime()) / 3_600_000;
    const freshnessScore = Math.max(0, Math.min(1, 1 - ageHours / 24));
    const sources = new Set(series.map((s) => s.source));
    const signal: IntelSignal = {
      id: nid("sig"),
      entityId,
      method: "deterministic_timeseries",
      algorithmVersion: SIGNAL_VERSION,
      signals: {
        growthRate,
        velocity,
        acceleration,
        momentum,
        activityScore: Math.abs(velocity),
        freshnessScore,
        sourceCoverage: sources.size,
        confidenceScore: Math.min(1, series.length / 5),
        observationCount: series.length,
      },
      evidence: {
        first: { id: first.id, value: first.value, observedAt: first.observedAt },
        last: { id: last.id, value: last.value, observedAt: last.observedAt },
      },
      inputObservationIds: series.map((s) => s.id),
      createdAt: nowIso(),
    };
    const existingIdx = signals.findIndex((s) => s.entityId === entityId);
    if (existingIdx >= 0) signals[existingIdx] = signal;
    else signals.push(signal);

    if (acceleration != null && series.length >= 3) {
      const kind: ChangeKind | null =
        acceleration > 0 && velocity > 0 ? "ACCELERATING" : acceleration < 0 && velocity < 0 ? "DECELERATING" : null;
      if (kind) {
        changes.push({
          id: nid("chg"),
          entityId,
          kind,
          metric,
          fromValue: mid.value,
          toValue: last.value,
          fromSnapshotId: mid.id,
          toSnapshotId: last.id,
          observedAt: last.observedAt,
          evidence: { acceleration, velocity, algorithmVersion: SIGNAL_VERSION },
          createdAt: nowIso(),
        });
      }
    }
    return signal;
  }

  function rebuildRankings(category = "fx_pair", timeWindow = "available"): IntelRanking[] {
    const pool = [...entities.values()].filter((e) => e.type === category);
    const scored = pool
      .map((entity) => {
        const signal = signals.find((s) => s.entityId === entity.id) ?? computeSignal(entity.id, metricFor(entity));
        if (!signal || signal.signals.observationCount < 2) {
          return null;
        }
        const growth = Math.abs(signal.signals.growthRate ?? 0);
        const vel = Math.abs(signal.signals.velocity ?? 0);
        const fresh = signal.signals.freshnessScore;
        const coverage = signal.signals.sourceCoverage;
        const conf = signal.signals.confidenceScore;
        const score = growth * 0.4 + vel * 0.2 + fresh * 0.15 + coverage * 0.1 + conf * 0.15;
        return { entity, signal, score };
      })
      .filter((row): row is NonNullable<typeof row> => row != null)
      .sort((a, b) => b.score - a.score);

    const batch: IntelRanking[] = scored.map((row, idx) => ({
      id: nid("rnk"),
      rankingVersion: RANKING_VERSION,
      category,
      timeWindow,
      rank: idx + 1,
      entityId: row.entity.id,
      score: row.score,
      explanation: {
        why: `${row.entity.displayName} ranked #${idx + 1} because |growthRate|=${fmt(row.signal.signals.growthRate)} velocity=${fmt(row.signal.signals.velocity)} freshness=${fmt(row.signal.signals.freshnessScore)} observations=${row.signal.signals.observationCount} sources=${row.signal.signals.sourceCoverage}.`,
        growthRate: row.signal.signals.growthRate,
        velocity: row.signal.signals.velocity,
        acceleration: row.signal.signals.acceleration,
        momentum: row.signal.signals.momentum,
        freshness: row.signal.signals.freshnessScore,
        sourceDiversity: row.signal.signals.sourceCoverage,
        confidence: row.signal.signals.confidenceScore,
        rankingVersion: RANKING_VERSION,
      },
      inputObservationIds: row.signal.inputObservationIds,
      createdAt: nowIso(),
    }));
    for (let i = rankings.length - 1; i >= 0; i -= 1) {
      if (rankings[i]?.category === category && rankings[i]?.rankingVersion === RANKING_VERSION) {
        rankings.splice(i, 1);
      }
    }
    rankings.push(...batch);
    return batch;
  }

  function metricFor(entity: IntelEntity) {
    if (entity.type === "fx_pair") return "rate";
    if (entity.type === "metric") return "value";
    if (entity.type === "company") return "employees_count";
    return "value";
  }

  function fmt(n: number | null) {
    if (n == null || !Number.isFinite(n)) return "n/a";
    return String(Math.round(n * 1e6) / 1e6);
  }

  function search(query: string, limit = 20) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits: IntelEntity[] = [];
    for (const e of entities.values()) {
      const blob = `${e.id} ${e.displayName} ${e.canonicalKey} ${JSON.stringify(e.attributes)}`.toLowerCase();
      if (blob.includes(q)) hits.push(e);
      if (hits.length >= limit) break;
    }
    return hits;
  }

  function flywheel() {
    const snapPerEntity = entities.size === 0 ? 0 : snapshots.length / entities.size;
    return {
      totalNormalizedRecords: entities.size + snapshots.length + relationships.length,
      uniqueEntities: entities.size,
      relationships: relationships.length,
      historicalSnapshots: snapshots.length,
      derivedIntelligenceRecords: signals.length + rankings.length,
      trackedEntities: watchlists.size,
      topics: [...entities.values()].filter((e) => e.type === "topic").length,
      averageSnapshotsPerEntity: snapPerEntity,
      providerCalls,
      providerCallsAvoided,
      acquisitionCostUsd,
      storeHitRatio: providerCalls + providerCallsAvoided === 0 ? 0 : providerCallsAvoided / (providerCalls + providerCallsAvoided),
      watchlistReuse: [...watchlists.values()].reduce((s, w) => s + w.items.length, 0),
    };
  }

  return {
    entities,
    relationships,
    snapshots,
    changes,
    signals,
    rankings,
    watchlists,
    agentRuns,
    upsertEntity,
    relate,
    appendSnapshot,
    computeSignal,
    rebuildRankings,
    search,
    flywheel,
    recordProviderCall(costUsd: number) {
      providerCalls += 1;
      acquisitionCostUsd += costUsd;
    },
    recordStoreHit() {
      providerCallsAvoided += 1;
    },
    getEntity(id: string) {
      return entities.get(id) ?? (byCanonical.has(id) ? entities.get(byCanonical.get(id)!) : undefined);
    },
    neighbors(id: string) {
      return relationships.filter((r) => r.fromId === id || r.toId === id);
    },
    history(entityId: string, metric?: string) {
      return snapshots
        .filter((s) => s.entityId === entityId && (!metric || s.metric === metric))
        .sort((a, b) => a.observedAt.localeCompare(b.observedAt));
    },
    createWatchlist(accountId: string, name: string) {
      const row: IntelWatchlist = { id: nid("wl"), accountId, name, createdAt: nowIso(), items: [] };
      watchlists.set(row.id, row);
      return row;
    },
    addWatchItem(watchlistId: string, accountId: string, targetKey: string, targetType: string) {
      const wl = watchlists.get(watchlistId);
      if (!wl || wl.accountId !== accountId) return null;
      if (wl.items.some((i) => i.targetKey === targetKey)) return wl;
      wl.items.push({ id: nid("wli"), targetKey, targetType, createdAt: nowIso() });
      return wl;
    },
    listWatchlists(accountId: string) {
      return [...watchlists.values()].filter((w) => w.accountId === accountId);
    },
    recordAgent(run: Omit<IntelAgentRun, "id" | "createdAt">) {
      const row: IntelAgentRun = { ...run, id: nid("agt"), createdAt: nowIso() };
      agentRuns.push(row);
      return row;
    },
    loadSnapshot(row: IntelSnapshot) {
      const key = `${row.entityId}|${row.metric}|${row.observedAt}|${row.source}`;
      if (snapshotKeys.has(key)) return;
      snapshots.push(row);
      snapshotKeys.add(key);
    },
    loadRelationship(row: IntelRelationship) {
      if (relationships.some((r) => r.fromId === row.fromId && r.toId === row.toId && r.kind === row.kind)) return;
      relationships.push(row);
    },
    loadChange(row: IntelChange) {
      if (changes.some((c) => c.id === row.id)) return;
      changes.push(row);
    },
    loadSignal(row: IntelSignal) {
      if (signals.some((s) => s.id === row.id)) return;
      const idx = signals.findIndex((s) => s.entityId === row.entityId);
      if (idx >= 0) signals[idx] = row;
      else signals.push(row);
    },
    trackedTargetKeys() {
      const keys = new Set<string>();
      for (const wl of watchlists.values()) {
        for (const item of wl.items) keys.add(item.targetKey);
      }
      return [...keys];
    },
  };
}

const g = globalThis as unknown as { __noroKnowledge?: KnowledgeStore };

export function getKnowledgeStore(): KnowledgeStore {
  if (!g.__noroKnowledge) g.__noroKnowledge = createKnowledgeStore();
  return g.__noroKnowledge;
}

export function resetKnowledgeStore() {
  g.__noroKnowledge = createKnowledgeStore();
  return g.__noroKnowledge;
}

export function ingestFxRates(
  store: KnowledgeStore,
  opts: {
    base: string;
    date: string | null;
    rates: Record<string, number>;
    source?: string;
    providerId?: string;
    rebuildRankings?: boolean;
    computeSignals?: boolean;
  },
) {
  if (!historicalTrackingAllowed(opts.providerId ?? "frankfurter-ecb")) {
    return { entities: 0, snapshots: 0, skipped: true as const };
  }
  const source = opts.source ?? "ECB statistics";
  const base = opts.base.toUpperCase();
  const observedAt = dateIso(opts.date ?? new Date().toISOString().slice(0, 10));
  const topic = store.upsertEntity({
    id: topicEntityId("foreign-exchange"),
    type: "topic",
    canonicalKey: "topic:foreign-exchange",
    displayName: "Foreign exchange",
    source,
    storagePolicy: "reusable_attributed",
    attributes: { category: "fx" },
  });
  const company = store.upsertEntity({
    id: companyEntityId("ecb"),
    type: "company",
    canonicalKey: "company:ecb",
    displayName: "European Central Bank",
    source,
    storagePolicy: "reusable_attributed",
    attributes: { website: "ecb.europa.eu" },
  });
  const site = store.upsertEntity({
    id: websiteEntityId("ecb.europa.eu"),
    type: "website",
    canonicalKey: "website:ecb.europa.eu",
    displayName: "ecb.europa.eu",
    source,
    storagePolicy: "reusable_attributed",
    attributes: { domain: "ecb.europa.eu" },
  });
  store.relate({
    fromId: company.id,
    toId: site.id,
    kind: "WEBSITE",
    confidence: 1,
    method: "deterministic",
    reason: "Official ECB domain from attribution source.",
    evidence: { domain: "ecb.europa.eu" },
    modelVersion: null,
  });
  store.relate({
    fromId: company.id,
    toId: topic.id,
    kind: "PUBLISHES",
    confidence: 1,
    method: "deterministic",
    reason: "ECB publishes euro reference rates.",
    evidence: { attribution: source },
    modelVersion: null,
  });
  const baseEnt = store.upsertEntity({
    id: currencyEntityId(base),
    type: "currency",
    canonicalKey: currencyEntityId(base),
    displayName: base,
    source,
    storagePolicy: "reusable_attributed",
    attributes: { code: base },
  });
  let snapCount = 0;
  for (const [quoteRaw, rate] of Object.entries(opts.rates)) {
    if (typeof rate !== "number" || !Number.isFinite(rate)) continue;
    const quote = quoteRaw.toUpperCase();
    const quoteEnt = store.upsertEntity({
      id: currencyEntityId(quote),
      type: "currency",
      canonicalKey: currencyEntityId(quote),
      displayName: quote,
      source,
      storagePolicy: "reusable_attributed",
      attributes: { code: quote },
    });
    const pair = store.upsertEntity({
      id: pairEntityId(base, quote),
      type: "fx_pair",
      canonicalKey: pairEntityId(base, quote),
      displayName: `${base}/${quote}`,
      source,
      storagePolicy: "reusable_attributed",
      attributes: { base, quote },
    });
    store.relate({
      fromId: pair.id,
      toId: baseEnt.id,
      kind: "BASE",
      confidence: 1,
      method: "deterministic",
      reason: "ISO currency code from ECB pair.",
      evidence: { base },
      modelVersion: null,
    });
    store.relate({
      fromId: pair.id,
      toId: quoteEnt.id,
      kind: "QUOTE",
      confidence: 1,
      method: "deterministic",
      reason: "ISO currency code from ECB pair.",
      evidence: { quote },
      modelVersion: null,
    });
    store.relate({
      fromId: pair.id,
      toId: topic.id,
      kind: "TOPIC",
      confidence: 1,
      method: "deterministic",
      reason: "FX pair belongs to foreign-exchange topic.",
      evidence: {},
      modelVersion: null,
    });
    const added = store.appendSnapshot({
      entityId: pair.id,
      metric: "rate",
      value: rate,
      observedAt,
      source,
      provenance: JSON.stringify({ provider: opts.providerId ?? "frankfurter-ecb", attribution: source }),
      confidence: 1,
      providerTimestamp: observedAt,
    });
    if (added.created) snapCount += 1;
    if (opts.computeSignals !== false) store.computeSignal(pair.id, "rate");
  }
  if (opts.rebuildRankings !== false) store.rebuildRankings("fx_pair", "available");
  return { entities: store.entities.size, snapshots: snapCount, skipped: false as const };
}

export function ingestWorldBank(
  store: KnowledgeStore,
  opts: {
    indicator: string;
    country: string;
    observations: Array<{ year?: unknown; value?: unknown; indicatorName?: unknown; country?: unknown }>;
    providerId?: string;
  },
) {
  if (!historicalTrackingAllowed(opts.providerId ?? "world-bank")) {
    return { snapshots: 0, skipped: true as const };
  }
  const key = `${opts.indicator}:${opts.country}`.toUpperCase();
  const entity = store.upsertEntity({
    id: metricEntityId("worldbank", key),
    type: "metric",
    canonicalKey: metricEntityId("worldbank", key),
    displayName: String(opts.observations[0]?.indicatorName ?? opts.indicator),
    source: "World Bank Open Data",
    storagePolicy: "reusable_attributed",
    attributes: { indicator: opts.indicator, country: opts.country },
  });
  const countryEnt = store.upsertEntity({
    id: `country:${opts.country.toUpperCase()}`,
    type: "country",
    canonicalKey: `country:${opts.country.toUpperCase()}`,
    displayName: String(opts.observations[0]?.country ?? opts.country),
    source: "World Bank Open Data",
    storagePolicy: "reusable_attributed",
    attributes: { iso: opts.country.toUpperCase() },
  });
  store.relate({
    fromId: entity.id,
    toId: countryEnt.id,
    kind: "COUNTRY",
    confidence: 1,
    method: "deterministic",
    reason: "World Bank countryiso3code.",
    evidence: { country: opts.country },
    modelVersion: null,
  });
  let snapCount = 0;
  for (const row of opts.observations) {
    const year = String(row.year ?? "");
    const value = Number(row.value);
    if (!/^\d{4}$/.test(year) || !Number.isFinite(value)) continue;
    const added = store.appendSnapshot({
      entityId: entity.id,
      metric: "value",
      value,
      observedAt: `${year}-12-31T00:00:00.000Z`,
      source: "World Bank Open Data",
      provenance: JSON.stringify({ provider: "world-bank", attribution: "Source: World Bank Open Data. CC BY 4.0." }),
      confidence: 1,
      providerTimestamp: `${year}-12-31T00:00:00.000Z`,
    });
    if (added.created) snapCount += 1;
  }
  store.computeSignal(entity.id, "value");
  store.rebuildRankings("metric", "available");
  return { snapshots: snapCount, skipped: false as const };
}

export function ingestWikidata(
  store: KnowledgeStore,
  opts: { id: string; title: string; description?: string | null; url?: string | null; officialWebsite?: string | null },
) {
  const entity = store.upsertEntity({
    id: `entity:wikidata:${opts.id}`,
    type: "company",
    canonicalKey: `wikidata:${opts.id}`,
    displayName: opts.title,
    source: "Wikidata",
    storagePolicy: "reusable_attributed",
    attributes: { wikidataId: opts.id, description: opts.description ?? null, url: opts.url ?? null },
  });
  if (opts.officialWebsite) {
    const domain = canonicalDomain(opts.officialWebsite);
    const site = store.upsertEntity({
      id: websiteEntityId(domain),
      type: "website",
      canonicalKey: websiteEntityId(domain),
      displayName: domain,
      source: "Wikidata",
      storagePolicy: "reusable_attributed",
      attributes: { domain, url: opts.officialWebsite },
    });
    store.relate({
      fromId: entity.id,
      toId: site.id,
      kind: "WEBSITE",
      confidence: 1,
      method: "deterministic",
      reason: "Wikidata P856 official website.",
      evidence: { p856: opts.officialWebsite },
      modelVersion: null,
    });
  }
  return entity;
}

function ingestB2bCompanies(
  store: KnowledgeStore,
  fields: Record<string, unknown>,
  providerId: string,
) {
  const lic = licenseForProvider(providerId);
  const rows: Array<Record<string, unknown>> = [];
  if (Array.isArray(fields.companies)) {
    for (const row of fields.companies) {
      if (row && typeof row === "object") rows.push(row as Record<string, unknown>);
    }
  }
  const nested = fields.entity;
  if (nested && typeof nested === "object") {
    const ent = nested as Record<string, unknown>;
    const attrs = (ent.attributes as Record<string, unknown> | undefined) ?? {};
    rows.push({
      name: ent.displayName ?? attrs.name,
      domain: attrs.domain,
      industry: attrs.industry,
      employeesCount: attrs.employeesCount,
      country: attrs.country,
      source: ent.source,
    });
  }
  if (typeof fields.name === "string") {
    rows.push({
      name: fields.name,
      domain: fields.domain,
      industry: fields.industry,
      employeesCount: fields.employeesCount,
      country: fields.country,
    });
  }
  for (const row of rows) {
    const name = String(row.name ?? row.displayName ?? "").trim();
    if (!name) continue;
    const domain = typeof row.domain === "string" && row.domain ? canonicalDomain(row.domain) : null;
    const id = domain
      ? companyEntityId(`domain:${domain}`)
      : companyEntityId(`name:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`);
    const company = store.upsertEntity({
      id,
      type: "company",
      canonicalKey: id,
      displayName: name,
      source: String(row.source ?? lic.source),
      storagePolicy: lic.storagePolicy,
      attributes: {
        domain,
        industry: typeof row.industry === "string" ? row.industry : null,
        country: typeof row.country === "string" ? row.country : null,
        employeesCount:
          typeof row.employeesCount === "number"
            ? row.employeesCount
            : typeof row.employees === "number"
              ? row.employees
              : null,
      },
    });
    if (domain) {
      const site = store.upsertEntity({
        id: websiteEntityId(domain),
        type: "website",
        canonicalKey: websiteEntityId(domain),
        displayName: domain,
        source: String(row.source ?? lic.source),
        storagePolicy: lic.storagePolicy,
        attributes: { domain },
      });
      store.relate({
        fromId: company.id,
        toId: site.id,
        kind: "OWNS",
        confidence: 1,
        method: "deterministic",
        reason: "Company domain from customer-funded acquisition.",
        evidence: { domain, provider: providerId },
        modelVersion: null,
      });
    }
    const employees =
      typeof row.employeesCount === "number"
        ? row.employeesCount
        : typeof row.employees === "number"
          ? row.employees
          : null;
    if (typeof employees === "number" && Number.isFinite(employees)) {
      store.appendSnapshot({
        entityId: company.id,
        metric: "employees_count",
        value: employees,
        observedAt: new Date().toISOString(),
        source: String(row.source ?? lic.source),
        provenance: JSON.stringify({
          provider: providerId,
          note: "NORO observation of a customer-funded collect. Not provider historical backfill.",
        }),
        confidence: 1,
      });
      store.computeSignal(company.id, "employees_count");
    }
  }
}

export function proposeAiJoin(input: {
  fromId: string;
  toId: string;
  kind: string;
  confidence: number;
  reason: string;
  evidence: Record<string, unknown>;
  modelVersion: string;
}): Omit<IntelRelationship, "id" | "createdAt" | "canonical"> & { canonical?: boolean } {
  return {
    fromId: input.fromId,
    toId: input.toId,
    kind: input.kind,
    confidence: input.confidence,
    method: "ai",
    reason: input.reason,
    evidence: { ...input.evidence, createdAt: nowIso() },
    modelVersion: input.modelVersion,
    canonical: false,
  };
}

export async function ingestFromEngine(
  spec: CapabilitySpec,
  input: Record<string, unknown>,
  routed: Extract<ProviderFetchResult, { ok: true }>,
  providerId: string,
) {
  const store = getKnowledgeStore();
  const fields = Object.fromEntries(
    Object.entries(routed.normalized.fields).map(([k, v]) => [k, v.value]),
  );
  if (spec.id === "fx.latest" || spec.id === "fx.convert") {
    const rates = (fields.rates ?? {}) as Record<string, number>;
    if (fields.rate != null && fields.quote) {
      rates[String(fields.quote)] = Number(fields.rate);
    }
    ingestFxRates(store, {
      base: String(fields.base ?? input.base ?? "EUR"),
      date: typeof fields.date === "string" ? fields.date : null,
      rates,
      source: String(fields.source ?? "ECB statistics"),
      providerId,
    });
  } else if (spec.id === "market.indicator") {
    ingestWorldBank(store, {
      indicator: String(fields.indicator ?? input.indicator ?? ""),
      country: String(fields.country ?? input.country ?? "WLD"),
      observations: Array.isArray(fields.observations)
        ? (fields.observations as Array<{ year?: unknown; value?: unknown }>)
        : [],
      providerId,
    });
  } else if (spec.id === "entity.profile") {
    ingestWikidata(store, {
      id: String(fields.id ?? ""),
      title: String(fields.title ?? ""),
      description: typeof fields.description === "string" ? fields.description : null,
      url: typeof fields.url === "string" ? fields.url : null,
      officialWebsite: typeof fields.officialWebsite === "string" ? fields.officialWebsite : null,
    });
  } else if (spec.id === "companies.profile" || spec.id === "companies.search") {
    ingestB2bCompanies(store, fields, providerId);
  }
  if (!process.env.NODE_TEST_CONTEXT) {
    void import("./intelligence-persist")
      .then(async (mod) => {
        const { prisma } = await import("@/lib/db");
        await mod.flushKnowledge(prisma, store);
      })
      .catch(() => undefined);
  }
}

export function parseEcbXml(xml: string): Array<{ date: string; rates: Record<string, number> }> {
  const days: Array<{ date: string; rates: Record<string, number> }> = [];
  const dayRe = /<Cube\s+time=["']([^"']+)["']>([\s\S]*?)<\/Cube>/gi;
  let match: RegExpExecArray | null;
  while ((match = dayRe.exec(xml))) {
    const date = match[1]!;
    const body = match[2]!;
    const rates: Record<string, number> = {};
    const cubeRe = /currency=["']([^"']+)["']\s+rate=["']([^"']+)["']/gi;
    let cube: RegExpExecArray | null;
    while ((cube = cubeRe.exec(body))) {
      const n = Number(cube[2]);
      if (Number.isFinite(n)) rates[cube[1]!.toUpperCase()] = n;
    }
    if (Object.keys(rates).length > 0) days.push({ date, rates });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

export async function bootstrapEcbHistory(
  store: KnowledgeStore,
  opts?: { fetchImpl?: typeof fetch; maxDays?: number },
) {
  const started = Date.now();
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const res = await fetchImpl("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml", {
    headers: { accept: "application/xml,text/xml", "user-agent": "NORO-Data/1.0 (https://n0ro.com/data; ECB statistics client)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`ecb_http_${res.status}`);
  const xml = await res.text();
  const days = parseEcbXml(xml).slice(-(opts?.maxDays ?? 90));
  let snapshots = 0;
  for (const day of days) {
    const result = ingestFxRates(store, {
      base: "EUR",
      date: day.date,
      rates: day.rates,
      source: "ECB statistics",
      providerId: "ecb-xml",
      rebuildRankings: false,
      computeSignals: false,
    });
    snapshots += result.snapshots;
  }
  store.rebuildRankings("fx_pair", "available");
  store.recordAgent({
    agent: "AcquisitionPlanner",
    inputIds: ["ecb-hist-90d"],
    outputIds: [...store.entities.keys()].slice(0, 20),
    model: null,
    confidence: 1,
    costUsd: 0,
    durationMs: Date.now() - started,
    status: "ok",
    error: null,
  });
  return {
    days: days.length,
    snapshots,
    entities: store.entities.size,
    relationships: store.relationships.length,
    durationMs: Date.now() - started,
  };
}

export function entityPayload(store: KnowledgeStore, id: string) {
  const entity = store.getEntity(id);
  if (!entity) return null;
  const rels = store.neighbors(entity.id);
  const history = store.history(entity.id);
  const signal = store.signals.find((s) => s.entityId === entity.id) ?? null;
  const ranking = store.rankings.find((r) => r.entityId === entity.id) ?? null;
  const entityChanges = store.changes.filter((c) => c.entityId === entity.id).slice(-20);
  return {
    identity: entity,
    relationships: rels,
    metrics: history.slice(-1),
    history,
    changes: entityChanges,
    trendSignals: signal,
    rankings: ranking,
    sourceCoverage: new Set(history.map((h) => h.source)).size,
    freshness: history.at(-1)?.observedAt ?? null,
    provenance: { source: entity.source, storagePolicy: entity.storagePolicy },
    historyAvailable: history.length > 0,
  };
}

export function intelligenceEnvelope(opts: {
  requestId: string;
  origin: "STORE_HIT" | "REFRESH" | "UPSTREAM" | "DERIVED";
  data: unknown;
  creditsUsed: number;
  creditsRemaining: number;
  confidence?: number;
  observedAt?: string | null;
  historyAvailable?: boolean;
  method?: string;
  algorithmVersion?: string;
  evidence?: unknown;
  inputObservationIds?: string[];
  sourceCoverage?: number;
  provenance?: unknown;
}) {
  return {
    ok: true as const,
    requestId: opts.requestId,
    request_id: opts.requestId,
    data: opts.data,
    sourceCoverage: opts.sourceCoverage ?? 1,
    origin: opts.origin,
    freshness: opts.observedAt ? (Date.now() - new Date(opts.observedAt).getTime() < 86_400_000 ? "fresh" : "aging") : "unknown",
    provenance: opts.provenance ?? { layer: "noro_intelligence" },
    confidence: opts.confidence ?? 1,
    observedAt: opts.observedAt ?? null,
    historyAvailable: opts.historyAvailable ?? false,
    creditsUsed: opts.creditsUsed,
    creditsRemaining: opts.creditsRemaining,
    method: opts.method,
    algorithmVersion: opts.algorithmVersion,
    evidence: opts.evidence,
    inputObservationIds: opts.inputObservationIds,
  };
}

export const MCP_TOOL_CONTRACT = [
  { name: "search_intelligence", rest: "GET/POST /api/v1/noro-data/search", description: "Store-first intelligence search" },
  { name: "find_trends", rest: "GET /api/v1/noro-data/trends", description: "Explainable rankings over stored observations" },
  { name: "search_companies", rest: "GET/POST /api/v1/noro-data/companies/search", description: "Store-first B2B company discovery; collect is customer-funded" },
  { name: "get_company", rest: "GET /api/v1/noro-data/companies/{domain}", description: "Company/domain intelligence" },
  { name: "search_people", rest: "GET/POST /api/v1/noro-data/people/search", description: "People discovery; enrich on demand" },
  { name: "search_leads", rest: "GET/POST /api/v1/noro-data/leads/search", description: "Lead join over stored companies/people" },
  { name: "get_entity_history", rest: "GET /api/v1/noro-data/entities/{id}", description: "Entity graph + snapshots" },
  { name: "get_topic", rest: "GET /api/v1/noro-data/topics/{topic}", description: "Topic intelligence" },
  { name: "get_changes", rest: "GET /api/v1/noro-data/changes", description: "Structured change events" },
  { name: "create_watchlist", rest: "POST /api/v1/noro-data/watchlists", description: "Track entities; coalesced refresh" },
] as const;

export function payloadHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
