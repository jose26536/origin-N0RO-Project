export type RegistrySourceCode = "us_ny" | "us_fl" | "us_sec" | string;

export type FieldVerificationStatus =
  | "SOURCE_ATTRIBUTED"
  | "NOT_PRESENT"
  | "NOT_VERIFIED_AS_MAILBOX";

export type RegistryCompany = {
  id: string;
  legalName: string;
  nameNormalised: string;
  jurisdiction: string;
  companyNumber: string;
  /** Present when a writer stored `facts.lei`. Current NY, FL, and SEC imports do not. */
  lei?: string | null;
  country: string;
  status: string;
  companyType: string;
  incorporationDate: string | null;
  registeredAddress: unknown;
  source: {
    sourceCode: string;
    sourceName: string;
    sourceUrl: string;
    sourceRecordId: string | null;
    licenceId: string;
    datasetTags: string[];
    snapshotDate: string;
    updatedAt: string;
    lastSeenAt: string | null;
  };
  fieldVerification: {
    legalName: FieldVerificationStatus;
    registeredAddress: FieldVerificationStatus;
    contacts: FieldVerificationStatus;
  };
  /** Always empty for current corpus — contacts are not in the registry DB. */
  contacts: [];
};

export type RegistrySearchQuery = {
  q?: string;
  companyNumber?: string;
  /** Exact `facts.lei` match. Not a name search. */
  lei?: string;
  jurisdiction?: string;
  country?: string;
  sourceCode?: string;
  /** Product dataset id/slug (e.g. noro_contractor_intelligence). */
  dataset?: string;
  status?: string;
  companyType?: string;
  limit: number;
  offset: number;
};

export type RegistrySearchResult = {
  results: RegistryCompany[];
  returned: number;
  limit: number;
  offset: number;
  nextOffset: number | null;
};

export type RegistryRepository = {
  search(query: RegistrySearchQuery): Promise<RegistrySearchResult>;
  getById(id: string): Promise<RegistryCompany | null>;
};
