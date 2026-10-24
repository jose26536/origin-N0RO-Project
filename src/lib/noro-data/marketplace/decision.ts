import type { DatasetStatus, LegalStatus, QualityStatus } from "./types";

export type AdminReviewAction =
  | "approve"
  | "reject"
  | "request_evidence"
  | "accept_quality_warn"
  | "publish"
  | "suspend"
  | "unpublish";

export type DecisionInput = {
  current: DatasetStatus;
  qualityStatus: QualityStatus;
  legalStatus: LegalStatus;
  highRiskBlocked: boolean;
  /** Explicit, audited human acceptance of a quality WARN. Never implied by legal approve. */
  qualityWarnAccepted: boolean;
  adminAction?: AdminReviewAction;
};

/**
 * Quality and legal stay separate.
 * - PASS: automated quality checks passed.
 * - WARN: non-fatal; requires explicit audited accept_quality_warn before publication.
 * - FAIL: blocking; never publish.
 * Uncertain rights → REVIEW_REQUIRED. High risk → BLOCKED.
 * Legal approve never auto-accepts a quality WARN.
 */
export function qualityGateSatisfied(
  qualityStatus: QualityStatus,
  qualityWarnAccepted: boolean,
): boolean {
  if (qualityStatus === "PASS") return true;
  if (qualityStatus === "WARN" && qualityWarnAccepted) return true;
  return false;
}

export function canPublish(input: {
  qualityStatus: QualityStatus;
  legalStatus: LegalStatus;
  status: DatasetStatus;
  qualityWarnAccepted: boolean;
}): boolean {
  return (
    input.status === "APPROVED" &&
    input.legalStatus === "APPROVED" &&
    qualityGateSatisfied(input.qualityStatus, input.qualityWarnAccepted)
  );
}

export function nextDatasetStatus(input: DecisionInput): DatasetStatus {
  if (input.adminAction === "suspend") return "SUSPENDED";
  if (input.adminAction === "reject") return "BLOCKED";
  if (input.adminAction === "request_evidence") return "REVIEW_REQUIRED";
  if (input.adminAction === "unpublish") return "APPROVED";

  if (input.highRiskBlocked) return "BLOCKED";

  if (input.current === "SCANNING") {
    if (input.qualityStatus === "FAIL") return "BLOCKED";
    if (input.legalStatus === "REJECTED") return "BLOCKED";
    // Automated path never reaches APPROVED/PUBLISHED — rights need human review.
    return "REVIEW_REQUIRED";
  }

  if (input.adminAction === "approve" || input.adminAction === "accept_quality_warn") {
    if (input.qualityStatus === "FAIL" || input.qualityStatus === "PENDING") {
      return "REVIEW_REQUIRED";
    }
    if (input.legalStatus !== "APPROVED") return "REVIEW_REQUIRED";
    if (!qualityGateSatisfied(input.qualityStatus, input.qualityWarnAccepted)) {
      return "REVIEW_REQUIRED";
    }
    return "APPROVED";
  }

  if (input.adminAction === "publish") {
    if (
      canPublish({
        qualityStatus: input.qualityStatus,
        legalStatus: input.legalStatus,
        status: input.current,
        qualityWarnAccepted: input.qualityWarnAccepted,
      })
    ) {
      return "PUBLISHED";
    }
    return input.current;
  }

  return input.current;
}

/** Human-readable blockers for sellers/admins (safe — no raw row data). */
export function explainDatasetState(input: {
  status: DatasetStatus;
  qualityStatus: QualityStatus;
  legalStatus: LegalStatus;
  qualityWarnAccepted: boolean;
  rightsUnresolved?: string[];
  qualityNotes?: string[];
}): { canPublish: boolean; blockers: string[]; requiredActions: string[] } {
  const blockers: string[] = [];
  const requiredActions: string[] = [];

  if (input.status === "BLOCKED") {
    blockers.push("Dataset is blocked and cannot be published.");
  }
  if (input.status === "SUSPENDED") {
    blockers.push("Dataset is suspended.");
  }
  if (input.qualityStatus === "FAIL") {
    blockers.push("Quality status is FAIL (blocking).");
    requiredActions.push("Fix data quality issues and re-import.");
  } else if (input.qualityStatus === "WARN" && !input.qualityWarnAccepted) {
    blockers.push("Quality status is WARN; an audited accept_quality_warn decision is required.");
    requiredActions.push("Admin must explicitly accept quality WARN with a written reason.");
  } else if (input.qualityStatus === "PENDING") {
    blockers.push("Quality scan has not completed.");
    requiredActions.push("Import a supported dataset file to run the quality scanner.");
  }

  if (input.legalStatus !== "APPROVED") {
    blockers.push(`Legal/rights status is ${input.legalStatus} (not APPROVED).`);
    if (input.legalStatus === "UNRESOLVED" || input.legalStatus === "PENDING" || input.legalStatus === "SELLER_CLAIMED") {
      requiredActions.push("Complete rights attestation, upload evidence, and await admin rights approval.");
    }
    if (input.legalStatus === "EVIDENCE_REVIEW") {
      requiredActions.push("Provide requested evidence documents for rights review.");
    }
    if (input.legalStatus === "REJECTED") {
      requiredActions.push("Rights were rejected; revise attestation/evidence or withdraw listing.");
    }
  }

  for (const q of input.rightsUnresolved?.slice(0, 5) ?? []) {
    blockers.push(`Unresolved rights question: ${q}`);
  }
  for (const n of input.qualityNotes?.slice(0, 3) ?? []) {
    if (/threshold|No data|FAIL/i.test(n)) blockers.push(n);
  }

  const publishOk = canPublish({
    status: input.status,
    qualityStatus: input.qualityStatus,
    legalStatus: input.legalStatus,
    qualityWarnAccepted: input.qualityWarnAccepted,
  });

  if (input.status !== "APPROVED" && input.status !== "PUBLISHED" && !blockers.length) {
    blockers.push(`Dataset status is ${input.status}; publication requires APPROVED.`);
  }

  return { canPublish: publishOk, blockers, requiredActions };
}

export function isPubliclyListed(status: DatasetStatus): boolean {
  return status === "PUBLISHED";
}

export function requireAdminReason(reason: string): string {
  const trimmed = reason.trim();
  if (trimmed.length < 8) {
    throw Object.assign(new Error("reason_required"), {
      code: "reason_required",
      message: "Admin decisions require a reason of at least 8 characters.",
    });
  }
  return trimmed.slice(0, 500);
}
