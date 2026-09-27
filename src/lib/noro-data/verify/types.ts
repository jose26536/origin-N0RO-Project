export type FieldStatus =
  | "OFFICIAL_SOURCE"
  | "SINGLE_SOURCE"
  | "CROSS_VERIFIED"
  | "CONFLICTING"
  | "REPORTED_NOT_PROVEN"
  | "NOT_FOUND"
  | "AMBIGUOUS";

export type VerifiedField<T = string | null> = {
  value: T;
  status: FieldStatus;
  source: string;
  sourceUrl: string | null;
  retrievedAt: string;
  note?: string;
};

export type VerifyCandidate = {
  lei: string;
  legalName: string;
  jurisdiction: string | null;
  entityStatus: string | null;
  score: number;
};

export type VerifiedProfile = {
  query: string;
  matchedBy: "LEI" | "NAME" | "DOMAIN";
  verificationStatus: FieldStatus;
  retrievedAt: string;
  fields: {
    legalName: VerifiedField;
    lei: VerifiedField;
    entityStatus: VerifiedField;
    registrationStatus: VerifiedField;
    jurisdiction: VerifiedField;
    registeredAddress: VerifiedField;
    headquartersAddress: VerifiedField;
    registrationAuthority: VerifiedField;
    registrationNumber: VerifiedField;
    legalForm: VerifiedField;
    parentLei: VerifiedField;
    ultimateParentLei: VerifiedField;
    secCik: VerifiedField;
    secTicker: VerifiedField;
  };
  candidates?: VerifyCandidate[];
  sourcesUsed: string[];
  disclaimer: string;
};

export type VerifyQuotaState = {
  visitorId: string;
  used: number;
  remaining: number;
  limit: number;
  paywall: boolean;
};

export const VERIFY_FREE_LIMIT = 3;
export const VERIFY_PAID_MONTHLY_USD = 39;
export const VERIFY_PAID_CHECKS = 50;
