import type { CanonicalCompany } from "../types";
import type { QueryPlan } from "./intent";
import { isHighConfidence } from "./quality";

export type AskHit = {
  id: string;
  name: string;
  domain: string | null;
  country: string | null;
  industry: string | null;
  companyClass: CanonicalCompany["companyClass"];
  confidence: number;
  freshness: string;
  sources: string[];
  whyMatched: string[];
  signals: Array<{ kind: string; value: number | null }>;
  qualityScore: number;
  evidence: CanonicalCompany["sourceProvenance"];
  verificationStatus: string;
  uncertainty: string[];
};

function countryOk(company: CanonicalCompany, plan: QueryPlan): boolean {
  if (plan.filters.country && company.country !== plan.filters.country) return false;
  if (plan.filters.region && (!company.country || !plan.filters.region.includes(company.country))) return false;
  return true;
}

function industryOk(company: CanonicalCompany, plan: QueryPlan): boolean {
  if (!plan.filters.industry) return true;
  const blob = `${company.industry ?? ""} ${company.classification?.industry ?? ""} ${company.classification?.subindustry ?? ""} ${company.topics.join(" ")} ${company.identifiers.sicDescription ?? ""} ${company.description ?? ""}`.toLowerCase();
  const want = plan.filters.industry.toLowerCase();
  if (want === "financial services") {
    return /finance|capital|bank|fintech|payment/.test(blob) || company.companyClass === "public_issuer";
  }
  if (want === "software") return /software|saas|ai|technology|737[0-4]/.test(blob);
  if (want === "retail") return /retail|ecommerce/.test(blob);
  return blob.includes(want) || (company.industry ?? "").toLowerCase().includes(want);
}

export function companySatisfies(company: CanonicalCompany, plan: QueryPlan): { ok: boolean; reasons: string[]; missing: string[] } {
  const reasons: string[] = [];
  const missing: string[] = [];
  if (plan.filters.companyClass) {
    if (company.companyClass !== plan.filters.companyClass) missing.push(`class≠${plan.filters.companyClass}`);
    else reasons.push(`classified ${company.companyClass}`);
  }
  if (!countryOk(company, plan)) missing.push("geography");
  else if (plan.filters.country || plan.filters.region) reasons.push(`geography ${company.country}`);
  if (!industryOk(company, plan)) missing.push("industry");
  else if (plan.filters.industry) reasons.push(`industry ${company.classification?.industry ?? company.industry}`);
  if (plan.filters.domainRequired) {
    if (!company.domain) missing.push("domain");
    else reasons.push(`domain ${company.domain}`);
  }
  if (plan.filters.tickerRequired) {
    if (!company.identifiers.ticker) missing.push("ticker");
    else reasons.push(`ticker ${company.identifiers.ticker}`);
  }
  if (plan.filters.topics?.length) {
    const have = new Set((company.topics ?? []).map((t) => t.toLowerCase()));
    const ok = plan.filters.topics.every((t) => have.has(t.toLowerCase()) || `${company.name} ${company.description ?? ""}`.toLowerCase().includes(t.toLowerCase()));
    if (!ok) missing.push("topics");
    else reasons.push(`topics ${plan.filters.topics.join(",")}`);
  }
  if (plan.filters.hiring) {
    missing.push("hiring_not_observed");
  }
  if (plan.filters.multiSource) {
    if (company.sourceCount < 2) missing.push("multi_source");
    else reasons.push(`${company.sourceCount} independent sources`);
  }
  if (plan.filters.verifiedDomain || plan.filters.domainRequired) {
    if (!company.domain) missing.push("verified_domain");
    else if (!reasons.some((r) => r.startsWith("domain "))) reasons.push(`verified domain ${company.domain}`);
  }
  if (plan.filters.recentlyChanged) {
    const ageHours = (Date.now() - new Date(company.lastSeenAt).getTime()) / 3_600_000;
    if (ageHours > 72 && company.sourceCount < 2) missing.push("recent_change");
    else reasons.push("recent observation or multi-source refresh");
  }
  if (plan.filters.targetCompany) {
    const token = plan.filters.targetCompany.toLowerCase();
    const blob = `${company.name} ${company.domain ?? ""} ${company.identifiers.ticker ?? ""}`.toLowerCase();
    const words = token.split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    if (blob.includes(token) || (words.length > 0 && words.every((t) => blob.includes(t)))) {
      reasons.push(`company ${company.name}`);
    } else missing.push("target_company");
  }
  if (plan.filters.similarTo) {
    const token = plan.filters.similarTo.toLowerCase();
    const blob = `${company.name} ${company.industry ?? ""} ${company.classification?.industry ?? ""} ${company.country ?? ""}`.toLowerCase();
    if (!blob.includes(token) && company.companyClass === "organization") missing.push("similar_to");
    else reasons.push(`similar class/geo to ${plan.filters.similarTo}`);
  }
  const q = plan.q.toLowerCase();
  const searchable = q
    .replace(/\b(find|show|give|me|companies|company|in|with|the|and|that|are|of|for|only|those|known|verified|multiple|independent|sources|changed|recently|recent|changes|\d+)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const structured =
    Boolean(plan.filters.companyClass) ||
    Boolean(plan.filters.industry) ||
    Boolean(plan.filters.country) ||
    Boolean(plan.filters.multiSource) ||
    Boolean(plan.filters.recentlyChanged) ||
    Boolean(plan.filters.domainRequired) ||
    Boolean(plan.filters.tickerRequired) ||
    Boolean(plan.filters.peopleRole);
  if (searchable.length >= 4 && !structured) {
    const blob = `${company.name} ${company.domain ?? ""} ${company.identifiers.ticker ?? ""}`.toLowerCase();
    if (!blob.includes(searchable) && !searchable.split(" ").some((t) => t.length > 3 && blob.includes(t))) {
      missing.push("text");
    } else reasons.push("name/domain match");
  }
  return { ok: missing.length === 0, reasons, missing };
}

export function countPlanCandidates(companies: CanonicalCompany[], plan: QueryPlan): number {
  let count = 0;
  for (const company of companies) {
    if (companySatisfies(company, plan).ok) count += 1;
  }
  return count;
}

export function executePlan(companies: CanonicalCompany[], plan: QueryPlan): AskHit[] {
  const hits: AskHit[] = [];
  for (const company of companies) {
    const check = companySatisfies(company, plan);
    if (!check.ok) continue;
    const qualityScore = company.quality?.score ?? company.confidence;
    hits.push({
      id: company.id,
      name: company.name,
      domain: company.domain,
      country: company.country,
      industry: company.classification?.industry ?? company.industry,
      companyClass: company.companyClass,
      confidence: company.confidence,
      freshness: company.lastVerifiedAt,
      sources: [...new Set(company.sourceProvenance.map((p) => p.sourceId))],
      whyMatched: check.reasons,
      signals: [
        { kind: "sourceCount", value: company.sourceCount },
        { kind: "quality", value: qualityScore },
      ],
      qualityScore,
      evidence: company.sourceProvenance,
      verificationStatus: company.sourceCount > 1 ? "MULTIPLE_SOURCES_RECORDED" : company.sourceCount === 1 ? "SINGLE_SOURCE" : "UNVERIFIED",
      uncertainty: company.quality?.issues ?? ["Quality review unavailable"],
    });
  }
  const rank = (a: AskHit, b: AskHit) => {
    for (const key of plan.ranking) {
      const av = key === "confidence" ? a.confidence : key === "sourceCount" ? (a.signals.find((s) => s.kind === "sourceCount")?.value ?? 0) : key === "freshness" ? Date.parse(a.freshness) : a.qualityScore;
      const bv = key === "confidence" ? b.confidence : key === "sourceCount" ? (b.signals.find((s) => s.kind === "sourceCount")?.value ?? 0) : key === "freshness" ? Date.parse(b.freshness) : b.qualityScore;
      if (bv !== av) return Number(bv) - Number(av);
    }
    return a.name.localeCompare(b.name);
  };
  return hits.sort(rank).slice(0, plan.limit);
}

export function verifyHits(companies: CanonicalCompany[], plan: QueryPlan, hits: AskHit[]): AskHit[] {
  const byId = new Map(companies.map((c) => [c.id, c]));
  return hits.filter((hit) => {
    const company = byId.get(hit.id);
    if (!company) return false;
    const check = companySatisfies(company, plan);
    if (!check.ok) return false;
    if (plan.filters.hiring && check.missing.includes("hiring_not_observed")) return false;
    return true;
  });
}

void isHighConfidence;
