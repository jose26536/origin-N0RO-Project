import type { CanonicalCompany, EntityMatch } from "../types";
import { compareRecords, shouldAutoMerge } from "../resolve";

export type ResolutionReview = EntityMatch & {
  reversible: true;
  clusterId: string;
};

export function reviewAmbiguous(left: CanonicalCompany, right: CanonicalCompany): ResolutionReview {
  const match = compareRecords(left, right);
  return {
    ...match,
    reversible: true,
    clusterId: `dup:${[left.id, right.id].sort().join("|")}`,
  };
}

export function mayMerge(review: ResolutionReview): boolean {
  return shouldAutoMerge(review);
}

export function clusterDuplicates(companies: CanonicalCompany[]): Map<string, string[]> {
  const clusters = new Map<string, string[]>();
  const byKey = new Map<string, string>();
  for (const company of companies) {
    const keys = [
      company.identifiers.cik ? `cik:${company.identifiers.cik.replace(/^0+/, "")}` : null,
      company.domain ? `dom:${company.domain}` : null,
      company.identifiers.openalex ? `oa:${company.identifiers.openalex}` : null,
    ].filter(Boolean) as string[];
    let canonical = company.id;
    for (const key of keys) {
      const existing = byKey.get(key);
      if (existing) {
        canonical = existing;
        break;
      }
    }
    for (const key of keys) byKey.set(key, canonical);
    const list = clusters.get(canonical) ?? [];
    if (!list.includes(company.id)) list.push(company.id);
    clusters.set(canonical, list);
  }
  return clusters;
}
