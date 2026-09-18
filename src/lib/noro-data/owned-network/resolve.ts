import type { CanonicalCompany, EntityMatch, MatchDecision, SourceRecord } from "./types";
import { slugName } from "./util";

function nameKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(inc|incorporated|corp|corporation|ltd|llc|plc|n\.?v\.?|sa|ag|gmbh|co)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function proposeCanonicalId(record: SourceRecord): string {
  if (record.identifiers.cik) {
    const cik = record.identifiers.cik.replace(/^0+/, "") || record.identifiers.cik;
    return `company:own:sec:${cik}`;
  }
  if (record.domain) return `company:own:dom:${record.domain}`;
  if (record.identifiers.openalex) return `company:own:oa:${record.identifiers.openalex}`;
  return `company:own:name:${slugName(record.name)}`;
}

export function compareRecords(a: SourceRecord | CanonicalCompany, b: SourceRecord | CanonicalCompany): EntityMatch {
  const aIds = "identifiers" in a ? a.identifiers : {};
  const bIds = "identifiers" in b ? b.identifiers : {};
  const aDomain = "domain" in a ? a.domain : null;
  const bDomain = "domain" in b ? b.domain : null;
  const reasons: string[] = [];
  let decision: MatchDecision = "UNRESOLVED";
  let confidence = 0;

  if (aIds.cik && bIds.cik && aIds.cik.replace(/^0+/, "") === bIds.cik.replace(/^0+/, "")) {
    reasons.push("same_cik");
    decision = "MATCHED";
    confidence = 0.99;
  } else if (aIds.cik && bIds.cik) {
    if (aIds.ticker && bIds.ticker && aIds.ticker === bIds.ticker) {
      return {
        leftId: "id" in a ? a.id : a.externalId,
        rightId: "id" in b ? b.id : b.externalId,
        decision: "CONFLICT",
        confidence: 0.2,
        matchReasons: ["same_ticker_different_cik"],
      };
    }
  }
  if (aIds.openalex && bIds.openalex && aIds.openalex === bIds.openalex) {
    reasons.push("same_openalex");
    decision = "MATCHED";
    confidence = Math.max(confidence, 0.99);
  }
  if (aDomain && bDomain && aDomain === bDomain) {
    reasons.push("same_verified_domain");
    decision = "MATCHED";
    confidence = Math.max(confidence, 0.98);
  }
  if (aIds.ticker && bIds.ticker && aIds.ticker === bIds.ticker && (a as { country?: string | null }).country === (b as { country?: string | null }).country) {
    reasons.push("same_ticker_country");
    if (decision !== "MATCHED") {
      decision = "MATCHED";
      confidence = Math.max(confidence, 0.95);
    }
  }

  const aName = nameKey("name" in a ? a.name : "");
  const bName = nameKey("name" in b ? b.name : "");
  const sameName = Boolean(aName && aName === bName);
  const aCountry = "country" in a ? a.country : null;
  const bCountry = "country" in b ? b.country : null;

  if (decision !== "MATCHED" && sameName && aDomain && bDomain && aDomain !== bDomain) {
    return {
      leftId: "id" in a ? a.id : a.externalId,
      rightId: "id" in b ? b.id : b.externalId,
      decision: "CONFLICT",
      confidence: 0.2,
      matchReasons: ["same_name_different_domain"],
    };
  }
  if (decision !== "MATCHED" && sameName && aCountry && bCountry && aCountry === bCountry) {
    reasons.push("exact_name_and_country");
    decision = "POSSIBLE_MATCH";
    confidence = 0.7;
  } else if (decision !== "MATCHED" && sameName) {
    reasons.push("exact_name_only");
    decision = "UNRESOLVED";
    confidence = 0.4;
  }

  return {
    leftId: "id" in a ? a.id : a.externalId,
    rightId: "id" in b ? b.id : b.externalId,
    decision,
    confidence,
    matchReasons: reasons,
  };
}

export function shouldAutoMerge(match: EntityMatch): boolean {
  return match.decision === "MATCHED" && match.confidence >= 0.95;
}
