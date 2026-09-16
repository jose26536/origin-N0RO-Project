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
  if (capabilityId === "entity.profile") {
    return `entity.profile:${String(input.id ?? input.q ?? "").trim().toLowerCase()}`;
  }
  return `${capabilityId}:${stableJson(input)}`;
}
