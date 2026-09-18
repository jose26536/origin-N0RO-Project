import type { NoroProductId } from "../../types";
import type { CanonicalCompany as OwnedCompany } from "../types";

export type QueryPlan = {
  version: string;
  product: NoroProductId;
  entity: "COMPANY";
  q: string;
  filters: {
    country?: string;
    region?: string[];
    industry?: string;
    companyClass?: OwnedCompany["companyClass"];
    domainRequired?: boolean;
    tickerRequired?: boolean;
    hiring?: boolean;
    momentum?: boolean;
    topics?: string[];
    similarTo?: string;
    multiSource?: boolean;
    recentlyChanged?: boolean;
    peopleRole?: string;
    targetCompany?: string;
    verifiedDomain?: boolean;
  };
  joins: string[];
  historicalCondition: string | null;
  ranking: Array<"momentum" | "confidence" | "freshness" | "sourceCount">;
  limit: number;
  actions: Array<"SEARCH" | "FILTER" | "JOIN" | "COMPARE" | "RANK" | "EXPLAIN" | "SAVE_LIST" | "CREATE_WATCHLIST">;
  evidence: string[];
};

export const PLAN_VERSION = "noro-ask/plan/2026-09-18";

const COUNTRY_ALIAS: Record<string, string> = {
  us: "US",
  usa: "US",
  america: "US",
  "united states": "US",
  france: "FR",
  germany: "DE",
  morocco: "MA",
  uk: "GB",
  britain: "GB",
  "united kingdom": "GB",
  canada: "CA",
  japan: "JP",
  china: "CN",
  india: "IN",
  israel: "IL",
  netherlands: "NL",
  sweden: "SE",
  switzerland: "CH",
  australia: "AU",
  brazil: "BR",
  singapore: "SG",
  uae: "AE",
  egypt: "EG",
  "saudi arabia": "SA",
};

const MENA = ["AE", "SA", "EG", "MA", "TN", "QA", "KW", "BH", "OM", "JO", "LB", "IQ", "DZ", "YE"];
const EUROPE = ["FR", "DE", "GB", "NL", "SE", "CH", "IT", "ES", "BE", "IE", "AT", "PT", "PL", "DK", "NO", "FI"];

function findCountry(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const [alias, code] of Object.entries(COUNTRY_ALIAS)) {
    if (new RegExp(`\\b${alias}\\b`, "i").test(lower)) return code;
  }
  return undefined;
}

export function parseIntent(text: string, previous?: QueryPlan): QueryPlan {
  const raw = text.trim();
  const lower = raw.toLowerCase();
  const evidence: string[] = ["deterministic_intent"];
  const limitMatch = lower.match(/\b(\d{1,4})\b/);
  const limit = Math.min(500, Math.max(1, Number(limitMatch?.[1] ?? previous?.limit ?? 50)));

  let product: QueryPlan["product"] = previous?.product ?? "leads";
  if (/\b(api|endpoint|schema|graph json)\b/.test(lower)) product = "api";
  else if (/\b(momentum|trend|watchlist|history|ranking|signal)\b/.test(lower)) product = "intelligence";
  else if (/\b(lead|people|decision maker|contact|sales)\b/.test(lower)) product = "leads";

  const filters: QueryPlan["filters"] = { ...(previous?.filters ?? {}) };
  const country = findCountry(lower);
  if (country) {
    filters.country = country;
    evidence.push(`country:${country}`);
  }
  if (/\bmena\b/.test(lower)) {
    filters.region = MENA;
    evidence.push("region:MENA");
  }
  if (/\beurope\b/.test(lower)) {
    filters.region = EUROPE;
    evidence.push("region:EUROPE");
  }
  if (/\b(public issuers?|public compan(?:y|ies)|listed|ticker)\b/.test(lower) || /\bsec\b/.test(lower)) {
    filters.companyClass = "public_issuer";
    evidence.push("class:public_issuer");
  }
  if (/\b(universit(?:y|ies)|institution|research|openalex)\b/.test(lower)) {
    filters.companyClass = "research_institution";
    evidence.push("class:research_institution");
  }
  if (/\b(website|domains?|verified domains?)\b/.test(lower)) {
    filters.domainRequired = true;
    filters.verifiedDomain = true;
    evidence.push("filter:domain");
  }
  if (/\b(multiple|multi[- ]source|independent sources)\b/.test(lower)) {
    filters.multiSource = true;
    evidence.push("filter:multi_source");
  }
  if (/\b(changed recently|recent changes?|recently changed)\b/.test(lower)) {
    filters.recentlyChanged = true;
    evidence.push("filter:recent_change");
  }
  if (/\b(decision makers?|cto|chief technology|vp sales|head of)\b/.test(lower)) {
    filters.peopleRole = /\bcto\b|chief technology/.test(lower) ? "CTO" : "decision_maker";
    product = "leads";
    evidence.push(`people:${filters.peopleRole}`);
    const at = lower.match(/(?:at|for|of)\s+([a-z0-9 .&'-]{2,80})$/);
    if (at?.[1]) {
      filters.targetCompany = at[1].replace(/\b(these companies|this company)\b/g, "").trim();
      evidence.push("target_company");
    }
  }
  if (/\bticker\b/.test(lower)) {
    filters.tickerRequired = true;
    evidence.push("filter:ticker");
  }
  if (/\b(hiring|jobs|careers|engineers|sales roles)\b/.test(lower)) {
    filters.hiring = true;
    evidence.push("filter:hiring");
  }
  if (/\b(momentum|accelerat|increasing hiring)\b/.test(lower)) {
    filters.momentum = true;
    evidence.push("filter:momentum");
  }
  if (/\b(ai|artificial intelligence)\b/.test(lower)) {
    filters.topics = [...new Set([...(filters.topics ?? []), "AI"])];
    filters.industry = filters.industry ?? "Software";
    evidence.push("topic:AI");
  }
  if (/\b(fintech|payments?|bank)\b/.test(lower)) {
    filters.industry = "Financial Services";
    filters.topics = [...new Set([...(filters.topics ?? []), "Fintech"])];
    evidence.push("industry:fintech");
  }
  if (/\b(saas|software)\b/.test(lower)) {
    filters.industry = filters.industry ?? "Software";
    evidence.push("industry:software");
  }
  if (/\becommerce|e-commerce\b/.test(lower)) {
    filters.industry = "Retail";
    evidence.push("industry:ecommerce");
  }
  const similar = lower.match(/similar to ([a-z0-9 .&'-]{2,60})/);
  if (similar?.[1]) {
    filters.similarTo = similar[1].trim();
    evidence.push("similar_to");
  }

  const joins: string[] = [];
  if (filters.hiring) joins.push("COMPANY→JOB");
  if (filters.topics?.length) joins.push("COMPANY→TOPIC");

  const actions: QueryPlan["actions"] = ["SEARCH", "FILTER", "RANK", "EXPLAIN"];
  if (joins.length) actions.splice(2, 0, "JOIN");
  if (/\bsave\b/.test(lower)) actions.push("SAVE_LIST");
  if (/\bwatchlist\b/.test(lower)) actions.push("CREATE_WATCHLIST");

  return {
    version: PLAN_VERSION,
    product,
    entity: "COMPANY",
    q: raw,
    filters,
    joins,
    historicalCondition: filters.momentum ? "hiringMomentum>baseline OR source_count increased" : null,
    ranking: filters.momentum ? ["momentum", "confidence", "sourceCount"] : ["confidence", "sourceCount", "freshness"],
    limit,
    actions,
    evidence,
  };
}

export function applyRefinement(previous: QueryPlan, text: string): QueryPlan {
  return parseIntent(text, previous);
}
