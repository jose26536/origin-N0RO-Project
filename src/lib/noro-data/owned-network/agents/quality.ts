import type { CanonicalCompany, CompanyQuality } from "../types";

export function assessQuality(company: CanonicalCompany): CompanyQuality {
  const issues: string[] = [];
  if (!company.domain) issues.push("missing_domain");
  if (!company.country) issues.push("missing_country");
  if (!company.description) issues.push("missing_description");
  if (company.sourceCount < 2) issues.push("single_source");
  if (!company.sourceProvenance.length) issues.push("weak_provenance");
  if (company.domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(company.domain)) issues.push("invalid_domain");
  if (company.classification && company.classification.confidence < 0.5) issues.push("low_confidence_classification");

  const ageHours = (Date.now() - new Date(company.lastVerifiedAt).getTime()) / 3_600_000;
  const freshness = Math.max(0, Math.min(1, 1 - ageHours / 168));
  const completeness = company.completeness;
  const confidence = company.confidence;
  const score = Math.max(
    0.05,
    Math.min(0.99, completeness * 0.35 + confidence * 0.35 + freshness * 0.15 + Math.min(1, company.sourceCount / 3) * 0.15),
  );
  const quality: CompanyQuality = {
    score,
    completeness,
    freshness,
    confidence,
    sourceCount: company.sourceCount,
    lastVerifiedAt: company.lastVerifiedAt,
    issues,
  };
  company.quality = quality;
  return quality;
}

export function isHighConfidence(company: CanonicalCompany): boolean {
  return (company.quality?.score ?? company.confidence) >= 0.7 && (company.quality?.issues.length ?? 0) < 3;
}
