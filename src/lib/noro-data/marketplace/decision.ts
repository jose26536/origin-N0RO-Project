import type { DatasetStatus, LegalStatus, QualityStatus } from "./types";

export type DecisionInput = {
  current: DatasetStatus;
  qualityStatus: QualityStatus;
  legalStatus: LegalStatus;
  highRiskBlocked: boolean;
  adminAction?: "approve" | "reject" | "request_evidence" | "publish" | "suspend" | "unpublish";
};

/**
 * Quality and legal stay separate. Publication requires quality PASS and legal APPROVED.
 * Uncertain rights → REVIEW_REQUIRED. High risk → BLOCKED. Never auto-approve from quality alone.
 */
export function nextDatasetStatus(input: DecisionInput): DatasetStatus {
  if (input.adminAction === "suspend") return "SUSPENDED";
  if (input.adminAction === "reject") return "BLOCKED";
  if (input.adminAction === "request_evidence") return "REVIEW_REQUIRED";
  if (input.adminAction === "unpublish") return "APPROVED";

  if (input.highRiskBlocked) return "BLOCKED";

  if (input.current === "SCANNING") {
    if (input.qualityStatus === "FAIL") return "BLOCKED";
    if (input.legalStatus === "REJECTED") return "BLOCKED";
    if (
      input.legalStatus === "UNRESOLVED" ||
      input.legalStatus === "EVIDENCE_REVIEW" ||
      input.legalStatus === "PENDING" ||
      input.legalStatus === "SELLER_CLAIMED"
    ) {
      return "REVIEW_REQUIRED";
    }
    if (input.qualityStatus === "PASS" && input.legalStatus === "APPROVED") return "APPROVED";
    if (input.qualityStatus === "WARN") return "REVIEW_REQUIRED";
    return "REVIEW_REQUIRED";
  }

  if (input.adminAction === "approve") {
    // WARN is allowed after human review (e.g. contact-shaped fields); FAIL never is.
    if (input.qualityStatus === "FAIL" || input.qualityStatus === "PENDING") return "REVIEW_REQUIRED";
    if (input.legalStatus !== "APPROVED") return "REVIEW_REQUIRED";
    return "APPROVED";
  }

  if (input.adminAction === "publish") {
    if (canPublish(input.qualityStatus, input.legalStatus, input.current)) {
      return "PUBLISHED";
    }
    return input.current;
  }

  return input.current;
}

/** Publication after reviewer approval. WARN may publish once a human accepted quality flags; FAIL never. */
export function canPublish(qualityStatus: QualityStatus, legalStatus: LegalStatus, status: DatasetStatus): boolean {
  const qualityOk = qualityStatus === "PASS" || qualityStatus === "WARN";
  return status === "APPROVED" && qualityOk && legalStatus === "APPROVED";
}

export function isPubliclyListed(status: DatasetStatus): boolean {
  return status === "PUBLISHED";
}
