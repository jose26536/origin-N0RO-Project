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
  matchedBy: "LEI" | "NAME" | "DOMAIN" | "COMPANY_NUMBER";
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
  /** NORO shared company id: the LEI when valid, otherwise COUNTRY:REGISTRY:number. */
  companyId?: string | null;
  /** Licence attribution a source requires to be shown with its data. */
  attribution?: string;
};

/** A UK company from a Companies House name search, offered when GLEIF has no match. */
export type UkCompanyCandidate = {
  companyId: string;
  companyNumber: string;
  legalName: string;
  status: string | null;
  companyType: string | null;
  incorporatedOn: string | null;
  addressSnippet: string | null;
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
