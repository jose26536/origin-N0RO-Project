/**
 * Short-lived in-process cache for identical Verify queries.
 * Avoids re-hitting GLEIF/SEC on rapid repeats within the same Node process.
 * Not a durable store — cold starts and multi-instance deploys miss as expected.
 */
import type { VerifyRunResult } from "./run";

type Entry = { expiresAt: number; result: VerifyRunResult };

const DEFAULT_TTL_MS = 5 * 60_000;
const store = new Map<string, Entry>();

export function verifyCacheKey(input: {
  query?: string;
  lei?: string;
  includeSec?: boolean;
  companyNumber?: string;
}): string {
  const lei = (input.lei ?? "").trim().toUpperCase();
  const query = (input.query ?? "").trim().toLowerCase();
  const sec = input.includeSec === false ? "0" : "1";
  const base = `${lei}|${query}|${sec}`;
  const companyNumber = (input.companyNumber ?? "").trim();
  return companyNumber ? `${base}|${companyNumber}` : base;
}

export function getCachedVerify(key: string): VerifyRunResult | null {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    store.delete(key);
    return null;
  }
  return hit.result;
}

export function setCachedVerify(key: string, result: VerifyRunResult, ttlMs = DEFAULT_TTL_MS): void {
  // Only cache successful outcomes (profile or ambiguous). Errors may be transient.
  if (!result.ok) return;
  store.set(key, { expiresAt: Date.now() + ttlMs, result });
}

/** Test helper */
export function clearVerifyCache(): void {
  store.clear();
}
