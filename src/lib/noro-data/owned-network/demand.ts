import { createHash } from "node:crypto";
import type { DemandSignal } from "./types";

const g = globalThis as unknown as { __noroDemand?: Map<string, DemandSignal> };

function bucket(query: string): string {
  const q = query.trim().toLowerCase();
  if (!q) return "empty";
  if (/\b(ai|saas|software)\b/.test(q)) return "software";
  if (/\b(bank|finance|capital)\b/.test(q)) return "finance";
  if (/\b(health|pharma|bio)\b/.test(q)) return "health";
  if (/\b(energy|oil|gas)\b/.test(q)) return "energy";
  if (/\b(univ|college|institute|lab)\b/.test(q)) return "research";
  return "general";
}

export function recordDemand(query: string) {
  if (!g.__noroDemand) g.__noroDemand = new Map();
  const category = bucket(query);
  const queryHash = createHash("sha256").update(query.trim().toLowerCase()).digest("hex").slice(0, 16);
  const key = `${category}:${queryHash}`;
  const existing = g.__noroDemand.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastSeenAt = new Date().toISOString();
    return existing;
  }
  const row: DemandSignal = { category, queryHash, count: 1, lastSeenAt: new Date().toISOString() };
  g.__noroDemand.set(key, row);
  return row;
}

export function demandSnapshot(): DemandSignal[] {
  return [...(g.__noroDemand?.values() ?? [])].sort((a, b) => b.count - a.count);
}

export function topDemandCategories(limit = 8): Array<{ category: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of demandSnapshot()) {
    counts.set(row.category, (counts.get(row.category) ?? 0) + row.count);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
