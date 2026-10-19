import type { LegalStatus, QualityReport, RightsAttestation, RightsReport } from "./types";

/**
 * Rights/licensing assessment. Distinguishes seller claims, automated hints,
 * and unresolved questions. Does NOT claim AI/legal certainty of ownership.
 */
export function runRightsScan(input: {
  datasetId: string;
  rights: RightsAttestation | null;
  quality?: QualityReport | null;
  evidenceCount: number;
}): RightsReport {
  const claims: string[] = [];
  const confirmed: string[] = [];
  const hints: string[] = [];
  const unresolved: string[] = [];
  const highRisk: string[] = [];
  const notes: string[] = [
    "Automated rights scanning cannot conclusively verify ownership or legal permission.",
    "Confirmed evidence requires uploaded documents plus reviewer approval.",
  ];

  const r = input.rights;
  if (!r) {
    unresolved.push("Seller has not submitted source/licence attestation.");
    return finish(input.datasetId, "PENDING", claims, confirmed, hints, unresolved, highRisk, notes, true);
  }

  if (r.sellerAttestationAccepted) claims.push("Seller accepted redistribution attestation.");
  else unresolved.push("Seller attestation not accepted.");

  for (const [label, value] of [
    ["sourceName", r.sourceName],
    ["ownershipAuthority", r.ownershipAuthority],
    ["collectionMethod", r.collectionMethod],
    ["licenceName", r.licenceName],
    ["dateCollected", r.dateCollected],
    ["updateFrequency", r.updateFrequency],
    ["intendedResaleRights", r.intendedResaleRights],
  ] as const) {
    if (String(value || "").trim()) claims.push(`Seller claimed ${label}.`);
    else unresolved.push(`Missing ${label}.`);
  }

  if (r.redistributionPermitted === true) claims.push("Seller claims redistribution permitted.");
  else if (r.redistributionPermitted === false) {
    highRisk.push("Seller indicates redistribution is not permitted.");
  } else unresolved.push("Redistribution permission unanswered.");

  if (r.commercialUsePermitted === true) claims.push("Seller claims commercial use permitted.");
  else if (r.commercialUsePermitted === false) {
    highRisk.push("Seller indicates commercial use is not permitted.");
  } else unresolved.push("Commercial-use permission unanswered.");

  if (r.attributionRequired === true) {
    claims.push("Attribution required (must appear on public listing and buyer terms).");
  } else if (r.attributionRequired == null) {
    unresolved.push("Attribution requirement unanswered.");
  }

  if (r.containsPersonalData === true) {
    highRisk.push("Seller indicates personal data may be present — manual review required.");
  } else if (r.containsPersonalData == null) {
    unresolved.push("Personal-data presence unanswered.");
  }

  if (input.quality?.sensitiveFlags.length) {
    hints.push(`Quality scan flagged: ${input.quality.sensitiveFlags.join(", ")}`);
    if (input.quality.sensitiveFlags.some((f) => f.includes("email") || f.includes("phone"))) {
      highRisk.push("Contact-shaped fields detected — treat as potential personal data.");
    }
  }

  if (input.evidenceCount > 0) {
    hints.push(`${input.evidenceCount} evidence file(s) uploaded (not auto-verified).`);
  } else {
    unresolved.push("No supporting evidence documents uploaded.");
  }

  if (/unknown|n\/a|none|tbd/i.test(r.licenceName || "")) {
    unresolved.push("Licence name is vague or placeholder.");
  }
  if (/scrape|scraping|harvest/i.test(r.collectionMethod || "")) {
    highRisk.push("Collection method suggests scraping — elevated review.");
  }

  let status: LegalStatus = "SELLER_CLAIMED";
  let requiresManual = true;

  if (highRisk.some((h) => /not permitted/i.test(h))) {
    status = "REJECTED";
    notes.push("Seller attestation conflicts with resale.");
  } else if (unresolved.length || highRisk.length || input.evidenceCount === 0) {
    status = "UNRESOLVED";
    requiresManual = true;
    notes.push("Uncertain rights must remain REVIEW_REQUIRED — never auto-approved.");
  } else if (r.sellerAttestationAccepted && r.redistributionPermitted && r.commercialUsePermitted) {
    // Still not APPROVED without human reviewer — only EVIDENCE_REVIEW
    status = "EVIDENCE_REVIEW";
    requiresManual = true;
    notes.push("Claims look complete; human rights review still required before APPROVED.");
  }

  return finish(input.datasetId, status, claims, confirmed, hints, unresolved, highRisk, notes, requiresManual);
}

function finish(
  datasetId: string,
  status: LegalStatus,
  sellerClaims: string[],
  confirmedEvidence: string[],
  automatedHints: string[],
  unresolvedQuestions: string[],
  highRiskFlags: string[],
  notes: string[],
  requiresManualReview: boolean,
): RightsReport {
  return {
    datasetId,
    reviewedAt: new Date().toISOString(),
    status,
    confirmedEvidence,
    sellerClaims,
    automatedHints,
    unresolvedQuestions,
    highRiskFlags,
    requiresManualReview,
    notes,
  };
}

/** Admin-only transition helper — never called by automated scanners. */
export function adminLegalDecision(
  current: RightsReport,
  decision: "approve" | "reject" | "request_evidence",
  reason: string,
): RightsReport {
  if (decision === "approve") {
    return {
      ...current,
      status: "APPROVED",
      reviewedAt: new Date().toISOString(),
      confirmedEvidence: [...current.confirmedEvidence, `Reviewer approved: ${reason}`],
      requiresManualReview: false,
      notes: [...current.notes, "Human rights approval recorded."],
    };
  }
  if (decision === "reject") {
    return {
      ...current,
      status: "REJECTED",
      reviewedAt: new Date().toISOString(),
      highRiskFlags: [...current.highRiskFlags, reason],
      requiresManualReview: false,
      notes: [...current.notes, "Human rights rejection recorded."],
    };
  }
  return {
    ...current,
    status: "EVIDENCE_REVIEW",
    reviewedAt: new Date().toISOString(),
    unresolvedQuestions: [...current.unresolvedQuestions, reason],
    requiresManualReview: true,
    notes: [...current.notes, "Further evidence requested."],
  };
}
