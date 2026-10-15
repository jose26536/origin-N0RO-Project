import type { NoroDataStore } from "../store";
import type { EvidenceFact } from "../ai/analyst";
import type { VerifiedProfile } from "./types";
import { runVerify } from "./run";
import { launchAsk } from "../launch-ask";
import { launchQuotaContext } from "../launch-quota";

const LABELS: Record<keyof VerifiedProfile["fields"], string> = {
  legalName: "Legal name", lei: "LEI", entityStatus: "Entity status", registrationStatus: "Registration status", jurisdiction: "Jurisdiction",
  registeredAddress: "Registered address", headquartersAddress: "Headquarters address", registrationAuthority: "Registration authority",
  registrationNumber: "Registration number", legalForm: "Legal form", parentLei: "Parent LEI", ultimateParentLei: "Ultimate parent LEI", secCik: "SEC CIK", secTicker: "SEC ticker",
};

export function verifiedFacts(profile: VerifiedProfile): EvidenceFact[] {
  return (Object.entries(profile.fields) as [keyof VerifiedProfile["fields"], VerifiedProfile["fields"][keyof VerifiedProfile["fields"]]][])
    .filter(([, f]) => f.value !== null && f.value !== "" && !["NOT_FOUND", "AMBIGUOUS"].includes(f.status))
    .map(([key, f]) => ({ id: `verify:${String(key)}`, kind: "VERIFIED_REGISTRY", source: f.sourceUrl ?? f.source, text: `${LABELS[key] ?? String(key)}: ${String(f.value)} (${f.status}, ${f.source}, retrieved ${f.retrievedAt})` }));
}

/** The profile is re-read server-side; client-supplied facts are never treated as verified. Metered as one Intelligence ask, charged only when AI analysis is produced. */
export async function verifyAnalysis(store: NoroDataStore, accountId: string, input: { lei?: string; query?: string }, deps: { run?: typeof runVerify; ask?: typeof launchAsk; remaining?: () => Promise<number> } = {}) {
  const lei = input.lei?.trim() ?? "", query = input.query?.trim() ?? "";
  if ((!lei && !query) || lei.length > 32 || query.length > 200) return { ok: false as const, status: 400, code: "invalid_query" };
  // Registry calls happen only for accounts that can actually be charged for the analysis.
  const remaining = await (deps.remaining ?? (async () => { const q = await launchQuotaContext(accountId, "intelligence"); return q.limit - await store.quotaUsed(q.bucket); }))();
  if (remaining <= 0) return { ok: false as const, status: 402, code: "intelligence_plan_required" };
  if (await store.hitRateLimit(`verify-analysis:${accountId}`, 10)) return { ok: false as const, status: 429, code: "rate_limited" };
  const verified = await (deps.run ?? runVerify)(lei ? { lei } : { query });
  if (!verified.ok) return { ok: false as const, status: verified.code === "not_found" ? 404 : 502, code: verified.code };
  if (verified.kind !== "profile") return { ok: false as const, status: 409, code: "ambiguous" };
  const profile = verified.profile, name = profile.fields.legalName.value ?? profile.query;
  const blocked: { code?: "account_paused" | "rate_limited" | "plan_limit" } = {};
  const ask = await (deps.ask ?? launchAsk)(store, accountId, `What evidence do you have about ${name}?`, "intelligence", undefined, { extraFacts: verifiedFacts(profile), blocked, chargeOnlyWithAnalysis: true, evidenceOnly: true });
  if (!ask) return blocked.code === "rate_limited" ? { ok: false as const, status: 429, code: "rate_limited" } : blocked.code === "account_paused" ? { ok: false as const, status: 423, code: "kill_switch" } : { ok: false as const, status: 402, code: "intelligence_plan_required" };
  return { ok: true as const, verified: profile, ask };
}
