import { createHash } from "node:crypto";
import { canonicalDomain } from "../intelligence";

export const OWNED_UA = "NORO-Data/0.1 (+https://n0ro.com/data; data@n0ro.com)";

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RateGate {
  private next = 0;
  constructor(private readonly minIntervalMs: number) {}
  async take() {
    const wait = this.next - Date.now();
    if (wait > 0) await sleep(wait);
    this.next = Date.now() + this.minIntervalMs;
  }
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashMetric(value: string): number {
  const buf = createHash("sha256").update(value).digest();
  return buf.readUInt32BE(0) / 0xffffffff;
}

export function slugName(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
}

export function normalizeDomain(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return canonicalDomain(value);
  } catch {
    return null;
  }
}

export function recordHash(input: {
  sourceId: string;
  externalId: string;
  name: string;
  domain?: string | null;
  identifiers: Record<string, string>;
}): string {
  return sha256(
    JSON.stringify({
      sourceId: input.sourceId,
      externalId: input.externalId,
      name: input.name.trim().toLowerCase(),
      domain: input.domain ?? "",
      identifiers: input.identifiers,
    }),
  );
}

export function nowIso(): string {
  return new Date().toISOString();
}
