/**
 * Discoverable Company Data datasets (product catalog metadata).
 * Commercial redistribution / paid phone access stay gated until counsel clears rights.
 */

export type DatasetFieldAvailability =
  | "available_source_confirmed"
  | "available_identity"
  | "not_in_source"
  | "withheld_until_rights_confirmed";

export type CompanyDataDataset = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  niche: string;
  source: {
    sourceCode: string;
    publisher: string;
    datasetId: string;
    sourceUrl: string;
    licenceId: string;
    licenceNote: string;
    updateFrequency: string;
  };
  coverage: {
    measuredAt: string;
    geography: string;
    activeRecords: number;
    withSourceConfirmedPhone: number;
    uniquePhones: number;
    withEmail: number;
    withWebsite: number;
    liveSodaActiveMatch: number | null;
  };
  fields: {
    name: string;
    availability: DatasetFieldAvailability;
    notes: string;
  }[];
  limitations: string[];
  filters: {
    sourceCode: string;
    status: string;
    companyType: string;
  };
  commercial: {
    listingReady: boolean;
    /** Paid access to phone values / full niche export. Always false until counsel clears L1–L4. */
    paidAccessEnabled: boolean;
    /** Public distribution of phone values via API/UI. Always false until counsel clears. */
    publicDistributionEnabled: boolean;
    /** Live Stripe / checkout for this niche. Kept false; also requires global livePayments. */
    liveCheckoutEnabled: boolean;
    /** Flip only after written counsel go on L1–L4. Default false. */
    redistributionRightsConfirmed: boolean;
    purchaseContactEmail: string;
    draftOfferSummary: string;
    blockedReason: string;
  };
  artifacts: {
    qualityReport: string;
    buyerSpec: string;
    redactedEvalSample: string;
    sampleApiResponse: string;
  };
};

export const NYC_ACTIVE_HIC_DATASET_ID = "nyc_active_home_improvement_contractor" as const;

export const NYC_ACTIVE_HIC_DATASET: CompanyDataDataset = {
  id: NYC_ACTIVE_HIC_DATASET_ID,
  slug: "nyc-active-home-improvement-contractors",
  title: "NYC Active Home Improvement Contractors",
  shortDescription:
    "Active NYC-licensed Home Improvement Contractors from DCWP Legally Operating Businesses, with organization phones as published on NYC Open Data.",
  description:
    "Provenance-backed Active NYC Home Improvement Contractor records filtered from NYC DCWP Legally Operating Businesses (w7w3-xahh). Includes license identity, address, and SOURCE_CONFIRMED organization phone when present in the open dataset. Not a verified calling list, not TCPA-cleared, and not national contractor coverage.",
  niche: NYC_ACTIVE_HIC_DATASET_ID,
  source: {
    sourceCode: "us_nyc_lob",
    publisher: "NYC Department of Consumer and Worker Protection (DCWP)",
    datasetId: "w7w3-xahh",
    sourceUrl: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
    licenceId: "us-nyc-open-data-tou",
    licenceNote:
      "Dataset machine-readable license is null on the portal record. Internal research tag us-nyc-open-data-tou is not counsel clearance for paid redistribution of contact_phone.",
    updateFrequency: "Weekly (portal metadata)",
  },
  coverage: {
    measuredAt: "2026-10-19",
    geography: "NYC licensees (addresses may include Outside NYC)",
    activeRecords: 13_385,
    withSourceConfirmedPhone: 12_983,
    uniquePhones: 12_845,
    withEmail: 0,
    withWebsite: 0,
    liveSodaActiveMatch: 13_385,
  },
  fields: [
    {
      name: "companyNumber",
      availability: "available_identity",
      notes: "Prefixed NYC license id (NYC-LOB-…-DCA)",
    },
    {
      name: "legalName",
      availability: "available_identity",
      notes: "Business name on license",
    },
    {
      name: "status",
      availability: "available_identity",
      notes: "Pilot scope is Active only",
    },
    {
      name: "companyType",
      availability: "available_identity",
      notes: "Home Improvement Contractor",
    },
    {
      name: "registeredAddress",
      availability: "available_identity",
      notes: "Street, city, postcode, borough when present",
    },
    {
      name: "business_phone",
      availability: "withheld_until_rights_confirmed",
      notes:
        "Present in scratch as SOURCE_CONFIRMED contact_phone for ~12,983 Active HIC. Full values are not returned by the public API or committed to git until commercial redistribution rights are confirmed.",
    },
    {
      name: "email",
      availability: "not_in_source",
      notes: "Not present in the NYC LOB dataset",
    },
    {
      name: "website",
      availability: "not_in_source",
      notes: "Not present in the NYC LOB dataset",
    },
  ],
  limitations: [
    "Phones are SOURCE_CONFIRMED from the open dataset only — not independently verified, dial-tested, or TCPA consent.",
    "No email, website, or named decision-maker fields in this niche.",
    "Coverage is Active NYC HIC licenses in the open dataset — not unlicensed operators, expired licenses, or nationwide contractors.",
    "Commercial redistribution / resale of contact_phone is not cleared; paid access stays disabled.",
    "Public API responses omit phone values until redistributionRightsConfirmed is flipped after counsel approval.",
  ],
  filters: {
    sourceCode: "us_nyc_lob",
    status: "Active",
    companyType: "Home Improvement Contractor",
  },
  commercial: {
    listingReady: true,
    paidAccessEnabled: false,
    publicDistributionEnabled: false,
    liveCheckoutEnabled: false,
    redistributionRightsConfirmed: false,
    purchaseContactEmail: "contact@n0ro.com",
    draftOfferSummary:
      "Draft pilot: monthly refresh of Active HIC identity + address + SOURCE_CONFIRMED org phone (~12.8k–13.0k usable). Pricing conversation only — not a live checkout SKU.",
    blockedReason:
      "Sales and phone redistribution remain disabled until counsel confirms NYC Open Data / DCWP commercial redistribution rights for contact_phone (L1–L4).",
  },
  artifacts: {
    qualityReport: "reports/noro-company-data/NYC_HIC_QUALITY_REPORT.md",
    buyerSpec: "reports/noro-company-data/NYC_HIC_BUYER_SPEC_AND_PILOT.md",
    redactedEvalSample: "reports/noro-company-data/fixtures/sample-nyc-hic-eval-100.csv",
    sampleApiResponse: "reports/noro-company-data/fixtures/sample-nyc-hic-api-response.json",
  },
};

export const COMPANY_DATA_DATASETS: readonly CompanyDataDataset[] = [NYC_ACTIVE_HIC_DATASET];

export function listCompanyDataDatasets(): CompanyDataDataset[] {
  return COMPANY_DATA_DATASETS.map((d) => ({ ...d }));
}

export function getCompanyDataDataset(idOrSlug: string): CompanyDataDataset | null {
  const key = idOrSlug.trim().toLowerCase();
  if (!key) return null;
  const hit = COMPANY_DATA_DATASETS.find(
    (d) => d.id.toLowerCase() === key || d.slug.toLowerCase() === key || d.niche.toLowerCase() === key,
  );
  return hit ? { ...hit } : null;
}

export function datasetAllowsPhoneValues(dataset: CompanyDataDataset): boolean {
  return (
    dataset.commercial.redistributionRightsConfirmed === true &&
    dataset.commercial.paidAccessEnabled === true &&
    dataset.commercial.publicDistributionEnabled === true
  );
}

export function datasetPurchaseAllowed(dataset: CompanyDataDataset, livePaymentsGlobal: boolean): boolean {
  return (
    dataset.commercial.listingReady &&
    dataset.commercial.redistributionRightsConfirmed === true &&
    dataset.commercial.paidAccessEnabled &&
    dataset.commercial.liveCheckoutEnabled &&
    livePaymentsGlobal
  );
}

/** Public-safe catalog projection (no phone values, no credentials). */
export function publicDatasetCatalogEntry(
  dataset: CompanyDataDataset,
  livePaymentsGlobal = false,
) {
  const purchaseAvailable = datasetPurchaseAllowed(dataset, livePaymentsGlobal);
  return {
    id: dataset.id,
    slug: dataset.slug,
    title: dataset.title,
    shortDescription: dataset.shortDescription,
    description: dataset.description,
    niche: dataset.niche,
    source: dataset.source,
    coverage: dataset.coverage,
    fields: dataset.fields,
    limitations: dataset.limitations,
    filters: dataset.filters,
    commercial: {
      listingReady: dataset.commercial.listingReady,
      paidAccessEnabled: dataset.commercial.paidAccessEnabled,
      publicDistributionEnabled: dataset.commercial.publicDistributionEnabled,
      liveCheckoutEnabled: dataset.commercial.liveCheckoutEnabled,
      redistributionRightsConfirmed: dataset.commercial.redistributionRightsConfirmed,
      purchaseAvailable,
      purchaseContactEmail: dataset.commercial.purchaseContactEmail,
      draftOfferSummary: dataset.commercial.draftOfferSummary,
      blockedReason: dataset.commercial.blockedReason,
    },
    artifacts: dataset.artifacts,
  };
}
