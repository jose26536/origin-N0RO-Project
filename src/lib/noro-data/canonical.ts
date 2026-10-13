import { createHash } from "node:crypto";

export function stableJson(value: unknown): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
  }
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  return JSON.stringify(value);
}

export function contentHash(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

export function canonicalFxRates(base: string): string {
  return `fx.rates:${base.trim().toUpperCase() || "EUR"}`;
}

export function canonicalWeb(kind: "extract" | "metadata", url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `web.${kind}:${parsed.protocol}//${host}${path}${parsed.search}`;
  } catch {
    return `web.${kind}:${url.trim()}`;
  }
}

export function canonicalKeyFor(
  capabilityId: string,
  input: Record<string, unknown>,
): string {
  if (capabilityId === "fx.latest" || capabilityId === "fx.convert") {
    return canonicalFxRates(String(input.base ?? "EUR"));
  }
  if (capabilityId === "web.extract") {
    return canonicalWeb("extract", String(input.url ?? ""));
  }
  if (capabilityId === "web.metadata") {
    return canonicalWeb("metadata", String(input.url ?? ""));
  }
  if (capabilityId === "content.search") {
    return `content.search:${String(input.q ?? "").trim().toLowerCase()}`;
  }
  if (capabilityId === "content.video" || capabilityId === "youtube.video") {
    return `youtube.video:${String(input.id ?? input.videoId ?? "").trim()}`;
  }
  if (capabilityId === "youtube.search") {
    const q = String(input.q ?? input.query ?? "").trim().toLowerCase();
    const type = String(input.type ?? "video").trim().toLowerCase();
    return `youtube.search:${q}:${type}:${String(input.pageToken ?? "")}`;
  }
  if (capabilityId === "youtube.channel") {
    const id = String(input.id ?? input.channelId ?? "").trim();
    const handle = String(input.handle ?? "").trim().toLowerCase();
    return `youtube.channel:${id || handle}`;
  }
  if (capabilityId === "youtube.comments") {
    return `youtube.comments:${String(input.videoId ?? input.id ?? "").trim()}`;
  }
  if (capabilityId === "youtube.playlist") {
    return `youtube.playlist:${String(input.id ?? input.playlistId ?? "").trim()}`;
  }
  if (capabilityId === "entity.profile") {
    return `entity.profile:${String(input.id ?? input.q ?? "").trim().toLowerCase()}`;
  }
  if (capabilityId === "market.indicator") {
    const indicator = String(input.indicator ?? input.id ?? "SP.POP.TOTL").trim();
    const country = String(input.country ?? "WLD").trim().toUpperCase();
    return `market.indicator:${country}:${indicator}`;
  }
  if (capabilityId === "companies.search" || capabilityId === "leads.search") {
    const q = String(input.q ?? input.query ?? "").trim().toLowerCase();
    const country = String(input.country ?? "").trim().toLowerCase();
    const industry = String(input.industry ?? "").trim().toLowerCase();
    const min = String(input.employeeMin ?? input.employees_count_gte ?? "");
    const max = String(input.employeeMax ?? input.employees_count_lte ?? "");
    return `${capabilityId}:${q}:${country}:${industry}:${min}:${max}${input.storeOnly === true || input.storeOnly === "true" ? ":store-only-v1" : ""}:${String(input.limit ?? "")}`;
  }
  if (capabilityId === "companies.profile") {
    return `company.profile:${String(input.domain ?? input.q ?? "").trim().toLowerCase()}`;
  }
  if (capabilityId === "people.search") {
    const q = String(input.q ?? input.query ?? input.full_name ?? "").trim().toLowerCase();
    const company = String(input.company ?? input.experience_company_name ?? "").trim().toLowerCase();
    return `people.search:${q}:${company}`;
  }
  return `${capabilityId}:${stableJson(input)}`;
}
