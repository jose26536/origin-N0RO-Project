import { z } from "zod";
import { contentHash } from "../canonical";
import type { NoroDataStore } from "../store";
import { PLAN_VERSION, type QueryPlan } from "../owned-network/agents/intent";

const token = z.string().trim().min(1).max(120);
const country = z.string().trim().regex(/^[A-Za-z]{2}$/).transform(v => v.toUpperCase());
export const icpSchema = z.object({
  name: z.string().trim().min(1).max(80),
  q: z.string().trim().max(120).default(""),
  filters: z.object({
    country: country.optional(), region: z.array(country).min(1).max(50).optional(),
    industry: token.optional(), companyClass: z.enum(["public_issuer", "research_institution", "private_company", "organization"]).optional(),
    domainRequired: z.boolean().optional(), tickerRequired: z.boolean().optional(), multiSource: z.boolean().optional(),
    topics: z.array(token).min(1).max(10).optional(), peopleRole: token.optional(), targetCompany: token.optional(),
  }).strict().default({}),
  ranking: z.array(z.enum(["confidence", "sourceCount", "freshness"])).min(1).max(3).default(["confidence", "sourceCount", "freshness"]),
  limit: z.number().int().min(1).max(20).default(10),
}).strict();
export type IcpDefinition = z.infer<typeof icpSchema>;
export type SavedIcp = IcpDefinition & { id: string; createdAt: string; status?: 'DRAFT'|'APPROVED'|'REJECTED'|'PAUSED'; version?: number; contentHash?: string; approvedAt?: string|null; approvedBy?: string|null };
const KEY = "leads:icps:v1";

// Reuse the existing account-scoped JSON persistence, including its Prisma adapter.
// This serializes same-process updates; the existing store has no cross-process CAS.
const queues = new Map<string, Promise<unknown>>();
export async function serializeLeadWrite<T>(accountId: string, fn: () => Promise<T>): Promise<T> {
  const previous = queues.get(accountId) ?? Promise.resolve();
  const pending = previous.catch(() => undefined).then(fn);
  queues.set(accountId, pending);
  try { return await pending; } finally { if (queues.get(accountId) === pending) queues.delete(accountId); }
}
export async function listIcps(store: NoroDataStore, accountId: string): Promise<SavedIcp[]> {
  const document = await store.getIdempotentResponse(accountId, KEY);
  return Array.isArray(document?.icps) ? structuredClone(document.icps as SavedIcp[]) : [];
}
export async function saveIcp(store: NoroDataStore, accountId: string, input: unknown): Promise<SavedIcp> {
  const definition = icpSchema.parse(input);
  if (definition.filters.region) definition.filters.region = [...new Set(definition.filters.region)].sort();
  if (definition.filters.topics) definition.filters.topics = [...new Set(definition.filters.topics)].sort();
  return serializeLeadWrite(accountId, async () => {
    const icps = await listIcps(store, accountId);
    const id = `icp_${contentHash(definition)}`;
    const existing = icps.find(i => i.id === id);
    if (existing) return existing;
    if (icps.length >= 100) throw new Error("ICP limit reached");
    const icp:SavedIcp = { ...definition, id, createdAt: new Date().toISOString(),status:'DRAFT',version:1,contentHash:contentHash(definition),approvedAt:null,approvedBy:null };
    await store.putIdempotentResponse(accountId, KEY, { version: 1, icps: [...icps, icp] });
    return structuredClone(icp);
  });
}
export function icpPlan(icp: IcpDefinition): QueryPlan {
  return {
    version: PLAN_VERSION, product: "leads", entity: "COMPANY", q: icp.q,
    filters: { ...icp.filters, ...(icp.q ? { targetCompany: icp.filters.targetCompany ?? icp.q } : {}) },
    joins: [], historicalCondition: null, ranking: icp.ranking, limit: icp.limit,
    actions: ["SEARCH", "FILTER", "RANK", "EXPLAIN", "SAVE_LIST"], evidence: ["structured_icp"],
  };
}
