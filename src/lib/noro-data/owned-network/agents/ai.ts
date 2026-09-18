import { createHash } from "node:crypto";
import { redactSecrets } from "../../secrets";

const ASSUMED_CALL_USD = 0.0002;

type CacheEntry = { value: unknown; at: string };

const g = globalThis as unknown as {
  __noroOwnedAi?: {
    calls: number;
    cacheHits: number;
    costUsd: number;
    cache: Map<string, CacheEntry>;
  };
};

function state() {
  if (!g.__noroOwnedAi) {
    g.__noroOwnedAi = { calls: 0, cacheHits: 0, costUsd: 0, cache: new Map() };
  }
  return g.__noroOwnedAi;
}

export function resetAiStats() {
  g.__noroOwnedAi = { calls: 0, cacheHits: 0, costUsd: 0, cache: new Map() };
}

export function aiStats() {
  const s = state();
  const denom = s.calls + s.cacheHits;
  return {
    calls: s.calls,
    cacheHits: s.cacheHits,
    costUsd: s.costUsd,
    cacheHitRate: denom === 0 ? 0 : s.cacheHits / denom,
    costPer1kEntities: s.calls === 0 ? 0 : (s.costUsd / Math.max(1, s.calls)) * 1000,
  };
}

export function hasOwnedAi(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.OPENAI_API_KEY?.trim());
}

function cacheKey(kind: string, payload: unknown): string {
  return createHash("sha256").update(`${kind}:${JSON.stringify(payload)}`).digest("hex");
}

/**
 * Selective AI. Deterministic fallback is the default.
 * Never logs secrets. Never used to invent result rows.
 */
export async function maybeAiJson<T>(opts: {
  kind: string;
  system: string;
  user: string;
  fallback: T;
  enabled?: boolean;
}): Promise<{ value: T; method: "ai" | "cache" | "rule"; costUsd: number }> {
  const s = state();
  const key = cacheKey(opts.kind, { user: opts.user });
  const hit = s.cache.get(key);
  if (hit) {
    s.cacheHits += 1;
    return { value: hit.value as T, method: "cache", costUsd: 0 };
  }
  if (!opts.enabled || !hasOwnedAi()) {
    return { value: opts.fallback, method: "rule", costUsd: 0 };
  }
  try {
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    s.calls += 1;
    s.costUsd += ASSUMED_CALL_USD;
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${opts.system}\nReturn ONLY JSON. Never invent companies, contacts, or facts.`,
        },
        { role: "user", content: opts.user },
      ],
    });
    const raw = completion.choices[0]?.message?.content;
    if (!raw) return { value: opts.fallback, method: "rule", costUsd: ASSUMED_CALL_USD };
    const parsed = JSON.parse(raw) as T;
    s.cache.set(key, { value: parsed, at: new Date().toISOString() });
    return { value: parsed, method: "ai", costUsd: ASSUMED_CALL_USD };
  } catch (error) {
    void redactSecrets(error instanceof Error ? error.message : "ai_failed");
    return { value: opts.fallback, method: "rule", costUsd: ASSUMED_CALL_USD };
  }
}
