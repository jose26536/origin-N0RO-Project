/**
 * Process-local sliding-window rate limiter for marketplace mutating actions.
 * Not a distributed limiter — sufficient for single-machine Fly and unit tests.
 */

type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();

export function resetMarketplaceRateLimitsForTests(): void {
  buckets.clear();
}

export function checkMarketplaceRateLimit(input: {
  key: string;
  limit: number;
  windowMs: number;
  now?: number;
}): { ok: true } | { ok: false; code: "rate_limited"; retryAfterMs: number } {
  const now = input.now ?? Date.now();
  const bucket = buckets.get(input.key) ?? { timestamps: [] };
  const cutoff = now - input.windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
  if (bucket.timestamps.length >= input.limit) {
    const oldest = bucket.timestamps[0] ?? now;
    buckets.set(input.key, bucket);
    return { ok: false, code: "rate_limited", retryAfterMs: Math.max(0, oldest + input.windowMs - now) };
  }
  bucket.timestamps.push(now);
  buckets.set(input.key, bucket);
  return { ok: true };
}
