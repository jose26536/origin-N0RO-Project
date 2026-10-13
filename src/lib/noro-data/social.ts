/** Shared social projection. No acquisition, persistence, credentials or identity store. */
import { listPeople } from "./owned-network/people";
import { normalizeEnrichment } from "./enrichment";
import { licenseForProvider } from "./licensing";
import { youtubeApiKeyFromEnv } from "./secrets";
import type { IntelSnapshot } from "./intelligence";
export const SOCIAL_NETWORKS = ["linkedin", "x", "reddit", "youtube", "tiktok", "instagram"] as const;
export type SocialNetwork = typeof SOCIAL_NETWORKS[number];
export const SOCIAL_CAPABILITIES = ["PROFILE", "POST", "ENGAGEMENT", "TREND", "COMPANY_SIGNAL", "PERSON_SIGNAL", "SEARCH"] as const;
export function socialRegistry(env: NodeJS.ProcessEnv = process.env) {
  return SOCIAL_NETWORKS.map(network => {
    const implemented = network === "youtube", configured = implemented && Boolean(youtubeApiKeyFromEnv(env));
    const provider = implemented ? "youtube" : null;
    const license = licenseForProvider(provider ?? network);
    return { network, STATUS: implemented ? "PARTIAL" : "BLOCKED", configured, live: false,
      LIVE_DATA: false, FIXTURE_DATA: false, provider, PROVIDER_REQUIRED: configured ? "NO" : "YES",
      authentication_required: true, missingDependency: implemented ? configured ? "live verification; derivative/resale permission" : "existing YouTube API credential; derivative/resale permission" : "approved adapter, credentials and source policy",
      cost: { newProviderUsd: 0, acquisition: "existing gateway only; quota controlled" },
      provenance: license.source, freshness: license.refreshPolicy,
      restrictions: { storage: license.storagePolicy, redistribution: license.redistributionPolicy, derivatives: license.derivativeNormalizedPermitted },
      capabilities: SOCIAL_CAPABILITIES.map(capability => {
        const supported = implemented && ["PROFILE", "POST", "ENGAGEMENT", "SEARCH"].includes(capability);
        return { capability, implemented: supported, configured: supported && configured, live: false,
          availability: supported && configured ? "CONFIGURED_UNVERIFIED" : "BLOCKED",
          endpoint: supported ? capability === "PROFILE" ? "youtube.channel" : capability === "SEARCH" ? "youtube.search" : "youtube.video" : null };
      }) };
  });
}
type Row = Record<string, unknown>;
const text = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
const count = (v: unknown) => (typeof v === "number" || typeof v === "string" && /^\d+$/.test(v)) && Number.isSafeInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null;
const date = (v: unknown, now: number) => text(v) && Number.isFinite(Date.parse(String(v))) && Date.parse(String(v)) <= now ? String(v) : null;
export type SocialContext = { network: SocialNetwork; provider: string; observedAt: string | null; provenance: unknown; confidence?: number | null; fixture?: boolean };
function evidence(ctx: SocialContext, now: number) {
  const observedAt = date(ctx.observedAt, now);
  return { network: ctx.network, providerId: ctx.provider, source: ctx.provider, provenance: ctx.provenance ?? null,
    observedAt, confidence: typeof ctx.confidence === "number" && Number.isFinite(ctx.confidence) && ctx.confidence >= 0 && ctx.confidence <= 1 ? ctx.confidence : null,
    fixture: ctx.fixture === true, freshness: { observedAt, ageSeconds: observedAt ? (now-Date.parse(observedAt))/1000 : null } };
}
export function normalizeSocialProfile(row: Row, ctx: SocialContext, now = Date.now()) {
  // Reuse P0.6 company resolution; never pass caller-supplied canonical IDs as proof.
  const resolved = normalizeEnrichment(ctx.provider, "companies.profile", { results: [{ name: row.displayName ?? row.title ?? row.name ?? "Social profile", domain: row.domain, identifiers: row.identifiers }] }, new Date(now).toISOString())[0];
  const people = listPeople().filter(p => p.sourceId === ctx.provider && p.externalId === text(row.profileId ?? row.id));
  const person = row.kind === "person" && people.length === 1 ? people[0] : null;
  return { ...evidence(ctx, now), profileId: text(row.profileId ?? row.id), profileUrl: text(row.profileUrl ?? row.url),
    handle: text(row.handle ?? row.customUrl), displayName: text(row.displayName ?? row.title ?? row.name),
    kind: row.kind === "person" || row.kind === "company" ? row.kind : null,
    companyId: person?.companyId ?? resolved?.company?.id ?? null, personId: person?.id ?? null, identityStatus: person || resolved?.company ? "RESOLVED" : "UNRESOLVED",
    followers: count(row.followers ?? row.subscriberCount), following: count(row.following), postCount: count(row.postCount ?? row.videoCount),
    verified: typeof row.verified === "boolean" && Boolean(row.verifiedEvidence) ? row.verified : null,
    verifiedEvidence: row.verifiedEvidence ?? null, createdAt: date(row.createdAt ?? row.publishedAt, now) };
}
export function normalizeSocialPost(row: Row, ctx: SocialContext, now = Date.now()) {
  return { ...evidence(ctx, now), postId: text(row.postId ?? row.id), author: text(row.author ?? row.channelId), url: text(row.url),
    // Keep a reference only. Provider content is never copied into a new social corpus.
    contentReference: text(row.url), publishedAt: date(row.publishedAt, now),
    engagement: { views: count(row.viewCount), likes: count(row.likeCount), comments: count(row.commentCount), shares: count(row.shareCount) } };
}
/** Eligible history already passed P0.5 licensing, timestamps and account isolation. */
export function socialSignals(history: IntelSnapshot[], changes: Array<{ metric: string; evidence: IntelSnapshot[] }>) {
  const eligible = new Set(history.filter(s => SOCIAL_NETWORKS.includes(s.source as SocialNetwork) && s.metric.startsWith(`social:${s.source}:`) && licenseForProvider(s.source).derivativeNormalizedPermitted).map(s => s.id));
  return changes.filter(c => c.evidence.length >= 2 && c.evidence.every(s => eligible.has(s.id)));
}
export function socialApiProjection(body: Row) {
  if (body.ok !== true || typeof body.capability !== "string" || !["youtube.channel", "youtube.video", "content.video"].includes(body.capability)) return body;
  const data = body.data as Row, meta = body.meta as Row;
  if (!data || !meta || meta.provider !== "youtube") return body;
  const ctx: SocialContext = { network: "youtube", provider: "youtube", observedAt: text(meta.fetchedAt), provenance: body.fieldProvenance };
  return { ...body, data: { ...data, social: body.capability === "youtube.channel" ? { profile: normalizeSocialProfile(data,ctx) } : { post: normalizeSocialPost(data,ctx) } } };
}
