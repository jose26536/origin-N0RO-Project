/**
 * Thin name-match scorer for NORO Verify (no Stage B identity stack required).
 */
import {
  isLegalFormCompletion,
  normalizeName,
  type GleifFlat,
} from "../v4/acquire/gleif/extract";

export type VerifyMatchFeatures = {
  exactNormalizedLegalName: boolean;
  legalFormSuffix: boolean;
  jurisdictionHint: boolean;
  entityStatusActive: boolean;
  ultimateParentFlag: boolean;
  hqCountryHint: boolean;
  score: number;
};

export function scoreCandidate(
  flat: GleifFlat,
  query: { name?: string; jurisdiction?: string; hqCountry?: string },
): VerifyMatchFeatures {
  const exact = Boolean(query.name && normalizeName(query.name) === normalizeName(flat.name));
  const suffix = Boolean(query.name && isLegalFormCompletion(query.name, flat.name) && !exact);
  const jurisdictionHint = Boolean(
    query.jurisdiction &&
      ((flat.jurisdiction ?? "").toUpperCase() === query.jurisdiction.toUpperCase() ||
        (flat.country ?? "").toUpperCase() === query.jurisdiction.toUpperCase()),
  );
  const entityStatusActive = (flat.entityStatus ?? "").toUpperCase() === "ACTIVE";
  const ultimateParentFlag = Boolean(flat.ultimateParentLei);
  const hqCountryHint = Boolean(
    query.hqCountry && (flat.country ?? "").toUpperCase() === query.hqCountry.toUpperCase(),
  );
  const score =
    (exact ? 50 : 0) +
    (suffix ? 30 : 0) +
    (jurisdictionHint ? 10 : 0) +
    (entityStatusActive ? 5 : 0) +
    (ultimateParentFlag ? 3 : 0) +
    (hqCountryHint ? 5 : 0);
  return {
    exactNormalizedLegalName: exact,
    legalFormSuffix: suffix,
    jurisdictionHint,
    entityStatusActive,
    ultimateParentFlag,
    hqCountryHint,
    score,
  };
}
