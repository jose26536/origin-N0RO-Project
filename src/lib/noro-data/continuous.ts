import { SOCIAL_NETWORKS, socialRegistry, socialSignals } from "./social";
import { getKnowledgeStore, historicalTrackingAllowed, type IntelSnapshot } from "./intelligence";

function eligible(s: IntelSnapshot, now: number) {
  const graph = getKnowledgeStore(), entity = graph.getEntity(s.entityId);
  const sources = s.source.split("+");
  return !entity?.attributes.accountId && sources.length > 0 && sources.every(historicalTrackingAllowed)
    && Boolean(s.provenance) && Number.isFinite(s.value) && s.confidence >= 0 && s.confidence <= 1
    && Number.isFinite(Date.parse(s.observedAt)) && Date.parse(s.observedAt) <= now;
}
export function explainChange(change: { metric: string; previousValue: number; currentValue: number; observedAt: string }) {
  const what = `${change.metric} changed from ${change.previousValue} to ${change.currentValue} (${change.observedAt}).`;
  const why = change.metric === "source_count" ? "Stored source coverage changed; this is not business growth."
    : change.metric === "profile_hash" ? "The stored profile fingerprint changed; individual changed fields are not available."
    : /hiring|job.*count|vacancies/.test(change.metric) ? "The observed hiring metric changed; this does not establish hiring plans or buying intent."
    : "An observed metric changed; its business significance requires review.";
  return { whatHappened: what, whyItMatters: why };
}
/** Evidence projection over existing history/changes. No acquisition, new watchlist store or delivery. */
export function continuousEntity(entityId: string, now = Date.now()) {
  const graph = getKnowledgeStore();
  const history = graph.snapshots.filter(s => s.entityId === entityId && eligible(s, now)).sort((a,b) => Date.parse(a.observedAt)-Date.parse(b.observedAt)).slice(-100);
  const byId = new Map(history.map(s => [s.id,s]));
  const seen = new Set<string>();
  const normalizedChanges = graph.changes.flatMap(c => {
    if (c.entityId !== entityId) return [];
    const from = byId.get(c.fromSnapshotId ?? ""), to = byId.get(c.toSnapshotId ?? "");
    const aggregate = c.metric === "source_count" || c.metric === "profile_hash";
    if (!from || !to || from.metric !== c.metric || to.metric !== c.metric || (!aggregate && from.source !== to.source)
      || Date.parse(from.observedAt) >= Date.parse(to.observedAt) || from.value !== c.fromValue || to.value !== c.toValue || from.value === to.value) return [];
    const key = `${from.id}:${to.id}`;
    if (seen.has(key)) return []; seen.add(key);
    const change = { id: key, entityId, metric: to.metric, kind: to.metric === "profile_hash" ? "CHANGED" : to.value > from.value ? "INCREASED" : "DECREASED",
      previousValue: from.value, currentValue: to.value, observedAt: to.observedAt, detectedAt: c.createdAt,
      source: [...new Set([from.source,to.source])], provenance: [from.provenance,to.provenance], evidence: [from,to],
      freshness: { observedAt: to.observedAt, ageSeconds: (now-Date.parse(to.observedAt))/1000 }, confidence: Math.min(from.confidence,to.confidence),
      verificationStatus: "EVIDENCE_SUPPORTED" };
    return [{ ...change, explanation: explainChange(change) }];
  }).slice(-50);
  const verifiedSignals = normalizedChanges.map(c => ({ ...c, id: `signal:${c.id}`, changeId: c.id,
    kind: /hiring|job.*count|vacancies/.test(c.metric) ? "hiring_metric_change" : c.metric === "profile_hash" ? "profile_change" : c.metric === "source_count" ? "source_coverage_change" : "observed_metric_change",
    action: { kind: "REVIEW_EVIDENCE", executed: false, requiresUserAction: true } }));
  // Legacy fields stay available to Brain consumers; only supported observations are retained.
  const changes = graph.changes.filter(c => normalizedChanges.some(n => n.id === `${c.fromSnapshotId}:${c.toSnapshotId}`));
  const signals = graph.signals.filter(s => s.entityId === entityId && s.inputObservationIds.length >= 2 && s.inputObservationIds.every(id => byId.has(id)));
  const social = { registry: socialRegistry(), signals: socialSignals(history, normalizedChanges), observations: history.filter(s => SOCIAL_NETWORKS.some(network => s.source === network && s.metric.startsWith(`social:${network}:`))) };
  return { social, history, changes, signals, normalizedChanges, verifiedSignals, STATUS: history.length ? "AVAILABLE" : "BLOCKED",
    PROVIDER_REQUIRED: history.length ? "NO" : "YES", reason: history.length ? "Observed records only; metric change is not proof of business growth." : "No licensed, evidence-backed observations available.",
    capabilities: { numericHistory: history.length ? "AVAILABLE" : "BLOCKED", registryStatus: "BLOCKED", leadership: "BLOCKED", hiring: history.some(s => /hiring|job.*count|vacancies/.test(s.metric)) ? "AVAILABLE" : "BLOCKED" } };
}
export function watchedEntityIds(accountId: string) {
  const graph = getKnowledgeStore();
  return new Set(graph.listWatchlists(accountId).flatMap(w => w.items.flatMap(item => {
    const entity = graph.getEntity(item.targetKey);
    return entity ? [entity.id] : [];
  })));
}
export function continuousWatchlist(accountId: string, now = Date.now()) {
  return [...watchedEntityIds(accountId)].map(entityId => ({ entityId, ...continuousEntity(entityId,now) }));
}
export function leadSignalFactors(entityId: string) {
  const intelligence = continuousEntity(entityId);
  const signals = intelligence.verifiedSignals;
  return { social: intelligence.social, signals, reasons: signals.map(s => `${s.explanation.whatHappened} ${s.explanation.whyItMatters}`), evidenceSupportedSignalCount: signals.length };
}
